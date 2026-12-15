import Link from "next/link";
import { Flash } from "@/components/Flash.tsx";
import { Icon } from "@/components/Icon.tsx";
import { pinImagePath } from "@/lib/pinimage.ts";
import { ITEM_SEL, hm, toItem, type ItemRow } from "@/lib/pinitem.ts";
import { db, getSettings, must } from "@/lib/db.ts";
import { addDays, fmt, localDate, zonedToUtc } from "@/lib/time.ts";
import { CalendarGrid } from "./CalendarGrid.tsx";

export default async function Calendar({ searchParams }: { searchParams: Promise<{ m?: string; day?: string; edit?: string; error?: string; ok?: string }> }) {
  const sp = await searchParams;
  const s = await getSettings();
  const today = localDate(new Date(), s.tz);
  const month = /^\d{4}-\d{2}$/.test(sp.m ?? "") ? sp.m! : today.slice(0, 7);
  const first = `${month}-01`;
  const weekday = (new Date(first + "T12:00:00Z").getUTCDay() + 6) % 7; // Monday = 0
  const gridStart = addDays(first, -weekday);
  const inMonthDays = Number(addDays(addDays(first, 32).slice(0, 7) + "-01", -1).slice(8));
  const days = Array.from({ length: Math.ceil((weekday + inMonthDays) / 7) * 7 }, (_, i) => addDays(gridStart, i));
  const prev = addDays(first, -1).slice(0, 7), next = addDays(first, 32).slice(0, 7);

  const rows = must(await db.from("schedules").select(ITEM_SEL)
    .gte("publish_at", zonedToUtc(days[0], "00:00", s.tz).toISOString())
    .lt("publish_at", zonedToUtc(addDays(days[days.length - 1], 1), "00:00", s.tz).toISOString())
    .order("publish_at")) as unknown as ItemRow[];
  // Waiting = drafted, with no schedule that is still going out or already out (a failed one doesn't count)
  const pinRows = must(await db.from("pins").select("id, title, updated_at, post_id, posts(title, url), schedules(status)").order("created_at", { ascending: false })) as unknown as
    { id: string; title: string; updated_at: string; post_id: string; posts: { title: string; url: string }; schedules: { status: string }[] }[];
  const waiting = pinRows.filter((p) => !p.schedules.some((x) => x.status !== "failed"));
  const byDay = new Map<string, ItemRow[]>();
  for (const r of rows) { const d = localDate(new Date(r.publish_at), s.tz); byDay.set(d, [...(byDay.get(d) ?? []), r]); }
  const editing = rows.find((r) => r.id === sp.edit);
  const boards = must(await db.from("boards").select("id, name").order("name")) as { id: string; name: string }[];
  const selected = editing ? localDate(new Date(editing.publish_at), s.tz) : /^\d{4}-\d{2}-\d{2}$/.test(sp.day ?? "") ? sp.day! : today.startsWith(month) ? today : first;
  const inMonth = rows.filter((r) => localDate(new Date(r.publish_at), s.tz).startsWith(month));
  const under = days.filter((d) => d.startsWith(month) && d >= today && (byDay.get(d)?.filter((r) => r.status !== "failed").length ?? 0) < s.daily_cap).length;
  const back = `/calendar?m=${month}&day=${selected}`;
  const kpis: [string, number, string, string][] = [
    ["Scheduled", inMonth.filter((r) => r.status === "scheduled").length, "waiting to go out", "scheduled"],
    ["Published", inMonth.filter((r) => r.status === "published").length, "this month", "published"],
    ["Failed", inMonth.filter((r) => r.status === "failed").length, "need attention", inMonth.some((r) => r.status === "failed") ? "failed" : ""],
    ["Open days", under, `under ${s.daily_cap} a day`, ""],
  ];

  return (
    <>
      <div className="head">
        <div>
          <h1>Calendar</h1>
          <p className="sub">See when pins go out and move them · all times in {s.tz}</p>
        </div>
      </div>
      <Flash sp={sp} />
      <section className="kpis" aria-label="This month">
        {kpis.map(([l, v, n, c]) => <div key={l} className={`kpi ${c}`}><span className="label">{l}</span><span className="v">{v}</span><span className="n">{n}</span></div>)}
      </section>

      <CalendarGrid today={today} nowHm={hm(new Date().toISOString(), s.tz)} slots={s.slots} back={back} boards={boards} openId={editing?.id}
        draftCount={waiting.length} drafts={waiting.slice(0, 40).map((p) => ({ id: p.id, src: pinImagePath(p), title: p.title, postId: p.post_id, postTitle: p.posts.title, url: p.posts.url }))}
        selectedLabel={fmt(selected + "T12:00:00Z", "UTC", { weekday: "long", day: "numeric", month: "long" })}
        header={
          <div className="card-head" style={{ marginBottom: 16 }}>
            <h2 id="month-h" style={{ fontSize: 22 }}>{fmt(first + "T12:00:00Z", "UTC", { month: "long", year: "numeric" })}</h2>
            <div className="row" style={{ gap: 6 }}>
              <Link className="btn sm icon" href={`/calendar?m=${prev}`} aria-label="Previous month"><Icon name="left" size={18} /></Link>
              <Link className="btn sm" href="/calendar">Today</Link>
              <Link className="btn sm icon" href={`/calendar?m=${next}`} aria-label="Next month"><Icon name="right" size={18} /></Link>
            </div>
          </div>
        }
        days={days.map((d) => {
          const items = byDay.get(d) ?? [];
          return {
            d, href: `/calendar?m=${month}&day=${d}`, current: d === selected,
            className: ["day", d === today ? "today" : "", d.startsWith(month) ? "" : "out"].join(" "),
            label: `${fmt(d + "T12:00:00Z", "UTC", { weekday: "long", day: "numeric", month: "long" })}: ${items.length} pins`,
            count: d.startsWith(month) && d >= today ? `${items.filter((r) => r.status !== "failed").length}/${s.daily_cap}` : undefined,
            items: items.map((r) => toItem(r, s.tz)),
          };
        })} />
    </>
  );
}
