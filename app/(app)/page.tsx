import Link from "next/link";
import { Submit } from "@/components/Submit.tsx";
import { Flash } from "@/components/Flash.tsx";
import { Icon } from "@/components/Icon.tsx";
import { pinImagePath, thumbOf } from "@/lib/pinimage.ts";
import { allRows, db, getSettings, must } from "@/lib/db.ts";
import { addDays, fmt, localDate, zonedToUtc } from "@/lib/time.ts";
import { createPinsForPost, retry, retryAll } from "@/app/actions.ts";
import { ITEM_SEL as SEL, toItem, type ItemRow as Row } from "@/lib/pinitem.ts";
import { PinButton } from "@/components/PinDialog.tsx";
import { healthIssues, overdueBefore } from "@/lib/health.ts";
import { LEAD_DAYS, seasonQueue } from "@/lib/season.ts";

type Draft = { id: string; updated_at: string; headline: string; posts: { id: string; title: string }; schedules: { status: string }[] };

export default async function Today({ searchParams }: { searchParams: Promise<{ error?: string; ok?: string }> }) {
  const sp = await searchParams;
  const s = await getSettings();
  const today = localDate(new Date(), s.tz);
  const dayStart = zonedToUtc(today, "00:00", s.tz).toISOString();
  const dayEnd = zonedToUtc(addDays(today, 1), "00:00", s.tz).toISOString();
  const weekEnd = zonedToUtc(addDays(today, 7), "00:00", s.tz).toISOString();

  type SP = { id: string; title: string; categories: string[]; peak_months: number[] | null; pins: { id: string; schedules: { status: string; publish_at: string }[] }[] };
  // One round of queries in parallel: each sequential await is a trip to the database
  const [todayRows, failed, failedCount, week, publishedWeek, pinsRes, latest, boardsRes, seasonRes, overdue, recent] = await Promise.all([
    db.from("schedules").select(SEL).gte("publish_at", dayStart).lt("publish_at", dayEnd).order("publish_at"),
    db.from("schedules").select(SEL).eq("status", "failed").order("publish_at", { ascending: false }).limit(5),
    db.from("schedules").select("id", { count: "exact", head: true }).eq("status", "failed"),
    db.from("schedules").select("id", { count: "exact", head: true }).eq("status", "scheduled").lt("publish_at", weekEnd),
    db.from("schedules").select("id", { count: "exact", head: true }).eq("status", "published").gte("published_at", zonedToUtc(addDays(today, -7), "00:00", s.tz).toISOString()),
    allRows((from, to) => db.from("pins").select("id, updated_at, headline, posts(id, title), schedules(status)").order("created_at", { ascending: false }).order("id").range(from, to)),
    db.from("posts").select("id, title, image_url, published_at, pins(id)").order("published_at", { ascending: false }).limit(1),
    db.from("boards").select("id, name").order("name"),
    allRows((from, to) => db.from("posts").select("id, title, categories, peak_months, pins(id, schedules(status, publish_at))").order("id").range(from, to)),
    db.from("schedules").select("id", { count: "exact", head: true }).eq("status", "scheduled").lt("publish_at", overdueBefore(s.last_tick_at)),
    db.from("schedules").select("error").eq("status", "failed").gte("publish_at", new Date(Date.now() - 86_400_000).toISOString()).limit(50),
  ]);
  const boards = must(boardsRes) as { id: string; name: string }[];
  const season = seasonQueue(must(seasonRes) as unknown as SP[], today, s.pins_per_post);
  const issues = healthIssues(s, {
    now: new Date(), envToken: !!process.env.PINTEREST_ACCESS_TOKEN?.trim(), wpUrl: !!process.env.WP_URL,
    overdue: overdue.count ?? 0, recentFailures: recent.data ?? [], fmt: (iso) => fmt(iso, s.tz),
  });
  const rows = must(todayRows) as unknown as Row[];
  const fails = must(failed) as unknown as Row[];
  const drafts = (must(pinsRes) as unknown as Draft[]).filter((p) => !p.schedules.some((x) => x.status !== "failed"));
  const byPost = new Map<string, { title: string; pins: Draft[] }>();
  for (const d of drafts) byPost.set(d.posts.id, { title: d.posts.title, pins: [...(byPost.get(d.posts.id)?.pins ?? []), d] });
  const newest = (latest.data?.[0] ?? null) as { id: string; title: string; image_url: string | null; published_at: string | null; pins: { id: string }[] } | null;

  const kpis: [string, number, string, string, string][] = [
    ["Scheduled", week.count ?? 0, `next 7 days · aim ${s.daily_cap * 7}`, "/calendar", "scheduled"],
    ["To review", drafts.length, `pins from ${byPost.size} ${byPost.size === 1 ? "article" : "articles"}`, "/posts?filter=review", "draft"],
    ["Published", publishedWeek.count ?? 0, "last 7 days", "/history?f=published", "published"],
    ["Failed", failedCount.count ?? fails.length, fails.length ? "need you" : "all good", "/history?f=failed", fails.length ? "failed" : ""],
  ];

  return (
    <>
      <div className="head">
        <div>
          <h1>Today</h1>
          <p className="sub">{fmt(new Date(), s.tz, { weekday: "long", day: "numeric", month: "long" })} · {rows.length} {rows.length === 1 ? "pin goes" : "pins go"} out today</p>
        </div>
      </div>
      <Flash sp={sp} />
      {issues.length ? (
        <section className="stack" style={{ gap: 8 }} aria-label="Connection health">
          {issues.map((x) => (
            <div key={x.text} className={`notice row health ${x.level === "warn" ? "warn" : ""}`} role={x.level === "bad" ? "alert" : "status"} style={{ flexWrap: "nowrap" }}>
              <Icon name="alert" size={20} />
              <span className="grow">{x.text}</span>
              <Link className="btn sm" href={x.href}>{x.action}</Link>
            </div>
          ))}
        </section>
      ) : null}
      {fails.length ? (
        <section className="notice failbar" role="alert" aria-labelledby="fail-h">
          <Icon name="alert" size={22} />
          <div className="grow">
            <strong id="fail-h">{failedCount.count ?? fails.length} {(failedCount.count ?? fails.length) === 1 ? "pin" : "pins"} could not be published</strong>
            <p className="small">Latest: “{fails[0].pins.title}” on {fails[0].boards.name}: {fails[0].error}</p>
          </div>
          <form action={retryAll}><input type="hidden" name="back" value="/" /><Submit className="btn sm primary" pending="Retrying…">Retry all</Submit></form>
          <Link className="btn sm" href="/history?f=failed">See them</Link>
        </section>
      ) : null}

      <section className="kpis" aria-label="At a glance">
        {kpis.map(([label, v, note, href, cls]) => (
          <Link key={label} href={href} className={`kpi ${cls}`}>
            <span className="label">{label}</span>
            <span className="v">{v}</span>
            <span className="n">{note}</span>
          </Link>
        ))}
      </section>

      {newest && !newest.pins.length ? (
        <section className="card pad row" aria-label="Newest post" style={{ flexWrap: "nowrap" }}>
          {newest.image_url ? <img src={newest.image_url} alt="" width={72} height={72} style={{ objectFit: "cover", borderRadius: 16, flex: "none" }} /> : null}
          <div className="grow">
            <p className="label">New on your blog{newest.published_at ? ` · ${fmt(newest.published_at, s.tz, { day: "numeric", month: "short" })}` : ""}</p>
            <strong style={{ fontSize: 17 }}>{newest.title}</strong>
            <p className="small muted">No pins yet.</p>
          </div>
          <form action={createPinsForPost}><input type="hidden" name="post_id" value={newest.id} /><Submit pending="Writing pins…" className="btn primary">Make pins</Submit></form>
        </section>
      ) : null}

      <div className="split">
        <div className="stack" style={{ gap: "var(--gap)" }}>
          <section className="card pad" aria-labelledby="review-h">
            <div className="card-head" style={{ marginBottom: 12 }}>
              <h2 id="review-h">Waiting for your review</h2>
              {byPost.size ? <span className="row" style={{ gap: 6 }}><Link className="btn sm primary" href="/review">Review one by one</Link><Link className="btn sm ghost" href="/posts?filter=review">See all<Icon name="right" size={16} /></Link></span> : null}
            </div>
            {byPost.size ? (
              <div className="list">
                {[...byPost].slice(0, 4).map(([id, p]) => (
                  <div key={id} className="listrow">
                    <div className="row thumbs" style={{ gap: 6, flexWrap: "nowrap", flex: "none" }}>
                      {p.pins.slice(0, 3).map((d) => <img key={d.id} className="thumb" src={thumbOf(pinImagePath(d))} alt="" loading="lazy" decoding="async" />)}
                    </div>
                    <span className="grow"><strong>{p.title}</strong><br /><span className="small muted">{p.pins.length} {p.pins.length === 1 ? "pin" : "pins"} drafted, not scheduled</span></span>
                    <Link className="btn sm" href={`/studio/${id}`}>Review</Link>
                  </div>
                ))}
              </div>
            ) : <p className="muted">Nothing waiting. <Link href="/create">Create pins</Link> from an article.</p>}
          </section>

          <section className="card pad" aria-labelledby="today-h">
            <div className="card-head" style={{ marginBottom: 12 }}>
              <h2 id="today-h">Going out today</h2>
              <Link className="btn sm ghost" href="/calendar">Calendar<Icon name="right" size={16} /></Link>
            </div>
            {rows.length ? (
              <div className="list">
                {rows.map((r) => (
                  <PinButton key={r.id} className="pin-open listrow" it={toItem(r, s.tz)} boards={boards} back="/" today={today}>
                    <span className="time">{fmt(r.publish_at, s.tz, { hour: "2-digit", minute: "2-digit", hourCycle: "h23" })}</span>
                    <img className="thumb" src={thumbOf(pinImagePath(r.pins))} alt="" loading="lazy" decoding="async" />
                    <span className="grow"><span style={{ fontWeight: 600 }}>{r.pins.title}</span><br /><span className="small muted">to {r.boards.name}</span></span>
                    <span className={`tag ${r.status}`}>{r.status}</span>
                  </PinButton>
                ))}
              </div>
            ) : <p className="muted">Nothing scheduled today. <Link href="/calendar">Open the calendar</Link> to see the gaps.</p>}
          </section>
        </div>

        <aside className="stack">
          <section className="card pad stack" aria-labelledby="needs-h" style={{ gap: 12 }}>
            <h2 id="needs-h">Needs you</h2>
            {fails.length ? fails.map((r) => (
              <div className="box row" key={r.id} style={{ alignItems: "flex-start", flexWrap: "nowrap" }}>
                <img className="thumb" src={thumbOf(pinImagePath(r.pins))} alt="" loading="lazy" decoding="async" />
                <div className="grow stack" style={{ gap: 6 }}>
                  <strong>{r.pins.title}</strong>
                  <span className="small" style={{ color: "var(--status-failed-ink)" }}>{r.boards.name}: {r.error}</span>
                  <div className="row" style={{ gap: 6 }}>
                    <form action={retry}><input type="hidden" name="schedule_id" value={r.id} /><input type="hidden" name="back" value="/" /><Submit className="btn sm primary" pending="Retrying…">Retry</Submit></form>
                    <PinButton className="btn sm" it={toItem(r, s.tz)} boards={boards} back="/" today={today}>Details</PinButton>
                  </div>
                </div>
              </div>
            )) : <p className="muted row" style={{ gap: 8 }}><span className="dot" />Nothing failed.</p>}
          </section>
          <section className="card pad stack" aria-labelledby="season-h" style={{ gap: 4 }}>
            <div className="card-head" style={{ marginBottom: 4 }}>
              <h2 id="season-h">Coming into season</h2>
              {season.length > 4 ? <Link className="btn sm ghost" href="/posts?filter=season">All {season.length}<Icon name="right" size={16} /></Link> : null}
            </div>
            {season.length ? (
              <div className="list">
                {season.slice(0, 4).map(({ post, lead, out }) => (
                  <div key={post.id} className="listrow" style={{ alignItems: "flex-start" }}>
                    <span className="grow">
                      <Link href={`/studio/${post.id}`} style={{ fontWeight: 600, color: "var(--text)", textDecoration: "none" }}>{post.title}</Link><br />
                      <span className="small muted">Peak {lead.label} · {lead.phase === "now" ? "in season now" : `starts in ${lead.days} days`} · {out ? `${out} ${out === 1 ? "pin" : "pins"} out` : "no pins out"}</span>
                    </span>
                    {post.pins.length
                      ? <Link className="btn sm" href={`/studio/${post.id}`}>Pins</Link>
                      : <form action={createPinsForPost}><input type="hidden" name="post_id" value={post.id} /><Submit pending="Writing…" className="btn sm">Make pins</Submit></form>}
                  </div>
                ))}
              </div>
            ) : <p className="small muted">No article peaks in the next {LEAD_DAYS} days, or each already has {s.pins_per_post} pins out. Set an article’s season from <Link href="/posts">Posts</Link>.</p>}
          </section>
          <section className="card pad stack" style={{ gap: 10 }} aria-labelledby="how-h">
            <h2 id="how-h">From article to pin</h2>
            {["Add an article: paste its link or pick a blog post.", "Pick each pin’s photo from the article and check the words.", "Choose boards and when they go out.", "Confirm, and they join the schedule."].map((t, i) => (
              <p key={t} className="row small" style={{ flexWrap: "nowrap", alignItems: "flex-start" }}><span className="chip accent" style={{ height: 24, minWidth: 24, justifyContent: "center", padding: 0 }}>{i + 1}</span>{t}</p>
            ))}
          </section>
        </aside>
      </div>
    </>
  );
}
