import Link from "next/link";
import { Submit } from "@/components/Submit.tsx";
import { pinImagePath } from "@/lib/pinimage.ts";
import { db, getSettings, must } from "@/lib/db.ts";
import { addDays, fmt, localDate, zonedToUtc } from "@/lib/time.ts";
import { Flash } from "@/components/Flash.tsx";
import { createPinsForPost, retry } from "@/app/actions.ts";

type Row = { id: string; publish_at: string; status: string; error: string | null; boards: { name: string }; pins: { id: string; title: string; updated_at: string; posts: { id: string; title: string } } };
const SEL = "id, publish_at, status, error, boards(name), pins(id, title, updated_at, posts(id, title))";

export default async function Today({ searchParams }: { searchParams: Promise<{ error?: string; ok?: string }> }) {
  const sp = await searchParams;
  const s = await getSettings();
  const today = localDate(new Date(), s.tz);
  const dayStart = zonedToUtc(today, "00:00", s.tz).toISOString();
  const dayEnd = zonedToUtc(addDays(today, 1), "00:00", s.tz).toISOString();
  const weekEnd = zonedToUtc(addDays(today, 7), "00:00", s.tz).toISOString();

  const [todayRows, failed, week, publishedWeek, posts, pinnedPosts, latest] = await Promise.all([
    db.from("schedules").select(SEL).gte("publish_at", dayStart).lt("publish_at", dayEnd).order("publish_at"),
    db.from("schedules").select(SEL).eq("status", "failed").order("publish_at", { ascending: false }).limit(5),
    db.from("schedules").select("id", { count: "exact", head: true }).eq("status", "scheduled").lt("publish_at", weekEnd),
    db.from("schedules").select("id", { count: "exact", head: true }).eq("status", "published").gte("published_at", zonedToUtc(addDays(today, -7), "00:00", s.tz).toISOString()),
    db.from("posts").select("id", { count: "exact", head: true }),
    db.from("pins").select("post_id"),
    db.from("posts").select("id, title, published_at").order("published_at", { ascending: false }).limit(1),
  ]);
  const rows = must(todayRows) as unknown as Row[];
  const fails = must(failed) as unknown as Row[];
  const neverPinned = (posts.count ?? 0) - new Set((pinnedPosts.data ?? []).map((p) => p.post_id)).size;
  const newest = latest.data?.[0];
  const newestHasPins = newest && (pinnedPosts.data ?? []).some((p) => p.post_id === newest.id);

  return (
    <>
      <div className="head">
        <div className="stack" style={{ gap: 4 }}>
          <h1>Today</h1>
          <span className="muted">{fmt(new Date(), s.tz, { weekday: "long", day: "numeric", month: "long" })} · {rows.length} pins going out · times in {s.tz}</span>
        </div>
        <Link className="btn primary" href="/posts">New pins from a post</Link>
      </div>
      <Flash sp={sp} />

      {newest && !newestHasPins ? (
        <section className="card pad row" aria-label="Newest post">
          <div className="grow stack" style={{ gap: 4 }}>
            <span className="small muted">Newest on WordPress · {newest.published_at ? fmt(newest.published_at, s.tz) : ""}</span>
            <strong style={{ fontSize: 18 }}>{newest.title}</strong>
            <span>No pins yet.</span>
          </div>
          <form action={createPinsForPost}><input type="hidden" name="post_id" value={newest.id} /><Submit pending="Writing pins with Gemini…" className="btn accent">Make pins</Submit></form>
        </section>
      ) : null}

      <section className="card kpis" aria-label="This week">
        <div><span className="muted">Scheduled, next 7 days</span><span className="v">{week.count ?? 0} pins</span><span className="small muted">target {s.daily_cap * 7}</span></div>
        <div><span className="muted">Published, last 7 days</span><span className="v">{publishedWeek.count ?? 0} pins</span></div>
        <div><span className="muted">Failed</span><span className="v" style={{ color: fails.length ? "var(--negative)" : undefined }}>{fails.length}</span></div>
        <div><span className="muted">Posts never pinned</span><span className="v">{neverPinned}</span><span className="small muted">of {posts.count ?? 0} posts</span></div>
      </section>

      <div className="split">
        <section className="card">
          <h2 style={{ padding: 16, borderBottom: "1px solid var(--rule)" }}>Going out today</h2>
          {rows.length ? rows.map((r) => (
            <div className="listrow" key={r.id}>
              <span className="num" style={{ width: 48 }}>{fmt(r.publish_at, s.tz, { hour: "2-digit", minute: "2-digit", hourCycle: "h23" })}</span>
              <img className="thumb" src={pinImagePath(r.pins)} alt="" />
              <div className="grow stack" style={{ gap: 2 }}>
                <Link className="ellipsis" href={`/studio/${r.pins.posts.id}`}>{r.pins.title}</Link>
                <span className="small muted">to {r.boards.name}</span>
              </div>
              <span className={`tag ${r.status}`}>{r.status}</span>
            </div>
          )) : <p className="muted" style={{ padding: 16, margin: 0 }}>Nothing scheduled today. <Link href="/calendar">Open the calendar</Link> to see the gaps.</p>}
        </section>
        <aside className="stack">
          <h2 style={{ fontSize: 16 }}>Needs you</h2>
          {fails.length ? fails.map((r) => (
            <div className="card pad row" key={r.id} style={{ alignItems: "flex-start" }}>
              <img className="thumb" src={pinImagePath(r.pins)} alt="" />
              <div className="grow stack" style={{ gap: 6 }}>
                <strong>{r.pins.title}</strong>
                <span className="small muted">to {r.boards.name}: {r.error}</span>
                <div className="row">
                  <Link className="btn" href={`/studio/${r.pins.posts.id}`}>Fix in Studio</Link>
                  <form action={retry}><input type="hidden" name="schedule_id" value={r.id} /><Submit className="btn ghost">Retry</Submit></form>
                </div>
              </div>
            </div>
          )) : <p className="muted" style={{ margin: 0 }}>Nothing failed.</p>}
        </aside>
      </div>
    </>
  );
}
