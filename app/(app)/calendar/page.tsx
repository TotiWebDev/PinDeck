import Link from "next/link";
import { Submit } from "@/components/Submit.tsx";
import { Flash } from "@/components/Flash.tsx";
import { Icon } from "@/components/Icon.tsx";
import { pinImagePath } from "@/lib/pinimage.ts";
import { db, getSettings, must } from "@/lib/db.ts";
import { addDays, fmt, localDate, zonedToUtc } from "@/lib/time.ts";
import { publishNow, reschedule, unschedule } from "@/app/actions.ts";

type Row = { id: string; publish_at: string; status: string; board_id: string; boards: { name: string }; pins: { id: string; title: string; updated_at: string; post_id: string } };
const hm = (iso: string, tz: string) => fmt(iso, tz, { hour: "2-digit", minute: "2-digit", hourCycle: "h23" });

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

  const rows = must(await db.from("schedules").select("id, publish_at, status, board_id, boards(name), pins(id, title, updated_at, post_id)")
    .gte("publish_at", zonedToUtc(days[0], "00:00", s.tz).toISOString())
    .lt("publish_at", zonedToUtc(addDays(days[days.length - 1], 1), "00:00", s.tz).toISOString())
    .order("publish_at")) as unknown as Row[];
  const byDay = new Map<string, Row[]>();
  for (const r of rows) { const d = localDate(new Date(r.publish_at), s.tz); byDay.set(d, [...(byDay.get(d) ?? []), r]); }
  const editing = rows.find((r) => r.id === sp.edit);
  const boards = editing ? must(await db.from("boards").select("id, name").order("name")) : [];
  const selected = editing ? localDate(new Date(editing.publish_at), s.tz) : /^\d{4}-\d{2}-\d{2}$/.test(sp.day ?? "") ? sp.day! : today.startsWith(month) ? today : first;
  const dayRows = byDay.get(selected) ?? [];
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

      <div className="split">
        <section className="card pad" aria-labelledby="month-h">
          <div className="card-head" style={{ marginBottom: 16 }}>
            <h2 id="month-h" style={{ fontSize: 22 }}>{fmt(first + "T12:00:00Z", "UTC", { month: "long", year: "numeric" })}</h2>
            <div className="row" style={{ gap: 6 }}>
              <Link className="btn sm icon" href={`/calendar?m=${prev}`} aria-label="Previous month"><Icon name="left" size={18} /></Link>
              <Link className="btn sm" href="/calendar">Today</Link>
              <Link className="btn sm icon" href={`/calendar?m=${next}`} aria-label="Next month"><Icon name="right" size={18} /></Link>
            </div>
          </div>
          <div className="cal">
            {["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map((d) => <div key={d} className="dow">{d}</div>)}
            {days.map((d) => {
              const items = byDay.get(d) ?? [];
              const live = items.filter((r) => r.status !== "failed").length;
              return (
                <Link key={d} href={`/calendar?m=${month}&day=${d}`} aria-current={d === selected ? "date" : undefined}
                  className={["day", d === today ? "today" : "", d.startsWith(month) ? "" : "out"].join(" ")}
                  aria-label={`${fmt(d + "T12:00:00Z", "UTC", { weekday: "long", day: "numeric", month: "long" })}: ${items.length} pins`}>
                  <span className="row" style={{ justifyContent: "space-between", gap: 4 }}>
                    <span className="d">{Number(d.slice(8))}</span>
                    {d.startsWith(month) && d >= today ? <span className="c">{live}/{s.daily_cap}</span> : null}
                  </span>
                  <span className="pins">
                    {items.slice(0, 6).map((r) => <img key={r.id} className={`thumb ${r.status}`} src={pinImagePath(r.pins)} alt="" />)}
                    {items.length > 6 ? <span className="c">+{items.length - 6}</span> : null}
                  </span>
                </Link>
              );
            })}
          </div>
          <p className="small muted" style={{ marginTop: 14 }}>Green ring: published. Red ring: failed. The count is pins still going out against your daily aim.</p>
        </section>

        <aside className="stack sticky">
          {editing ? (
            <form action={reschedule} className="card pad stack">
              <input type="hidden" name="schedule_id" value={editing.id} /><input type="hidden" name="back" value={back} />
              <div className="card-head"><h2>Move pin</h2><Link className="btn sm ghost" href={back}>Close</Link></div>
              <div className="row" style={{ flexWrap: "nowrap", alignItems: "flex-start" }}>
                <img src={pinImagePath(editing.pins)} alt="" style={{ width: 96, aspectRatio: "2/3", borderRadius: 14, objectFit: "cover" }} />
                <div className="stack" style={{ gap: 6 }}><strong>{editing.pins.title}</strong><span className={`tag ${editing.status}`}>{editing.status}</span><span className="small muted">{fmt(editing.publish_at, s.tz)}</span></div>
              </div>
              {editing.status === "scheduled" || editing.status === "failed" ? (
                <>
                  <div className="grid2" style={{ gridTemplateColumns: "1fr 1fr", gap: 8 }}>
                    <label className="field">Day<input type="date" name="date" defaultValue={localDate(new Date(editing.publish_at), s.tz)} /></label>
                    <label className="field">Time<input type="time" name="time" defaultValue={hm(editing.publish_at, s.tz)} /></label>
                  </div>
                  <label className="field">Board
                    <select name="board_id" defaultValue={editing.board_id}>{boards.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}</select>
                  </label>
                  <div className="row">
                    <Submit className="btn primary">Move</Submit>
                    <Submit className="btn" formAction={publishNow} pending="Publishing…">Publish now</Submit>
                    <Link className="btn" href={`/studio/${editing.pins.post_id}`}>Edit pin</Link>
                    <Submit className="btn danger" formAction={unschedule}>Remove</Submit>
                  </div>
                </>
              ) : null}
            </form>
          ) : null}
          <section className="card pad" aria-labelledby="day-h">
            <p className="label">Selected day</p>
            <h2 id="day-h" style={{ margin: "4px 0 12px" }}>{fmt(selected + "T12:00:00Z", "UTC", { weekday: "long", day: "numeric", month: "long" })}</h2>
            {dayRows.length ? (
              <div className="list">
                {dayRows.map((r) => (
                  <Link key={r.id} href={`${back}&edit=${r.id}`} className="listrow" style={{ textDecoration: "none", color: "var(--text)", background: r.id === editing?.id ? "var(--accent-soft)" : undefined, borderRadius: 12, paddingInline: 8 }}>
                    <span className="time">{hm(r.publish_at, s.tz)}</span>
                    <img className="thumb" src={pinImagePath(r.pins)} alt="" />
                    <span className="grow stack" style={{ gap: 4 }}><span style={{ fontWeight: 600, lineHeight: 1.3 }}>{r.pins.title}</span><span className="small muted">{r.boards.name}</span><span><span className={`tag ${r.status}`}>{r.status}</span></span></span>
                  </Link>
                ))}
              </div>
            ) : <p className="muted">No pins on this day. <Link href="/posts?filter=review">Pins to review</Link></p>}
          </section>
        </aside>
      </div>
    </>
  );
}
