import Link from "next/link";
import { Submit } from "@/components/Submit.tsx";
import { pinImagePath } from "@/lib/pinimage.ts";
import { db, getSettings, must } from "@/lib/db.ts";
import { addDays, fmt, localDate, zonedToUtc } from "@/lib/time.ts";
import { Flash } from "@/components/Flash.tsx";
import { reschedule, unschedule } from "@/app/actions.ts";

type Row = { id: string; publish_at: string; status: string; board_id: string; boards: { name: string }; pins: { id: string; title: string; updated_at: string; post_id: string } };

export default async function Calendar({ searchParams }: { searchParams: Promise<{ m?: string; edit?: string; error?: string; ok?: string }> }) {
  const sp = await searchParams;
  const s = await getSettings();
  const today = localDate(new Date(), s.tz);
  const month = /^\d{4}-\d{2}$/.test(sp.m ?? "") ? sp.m! : today.slice(0, 7);
  const first = `${month}-01`;
  const weekday = (new Date(first + "T12:00:00Z").getUTCDay() + 6) % 7; // Monday = 0
  const gridStart = addDays(first, -weekday);
  const days = Array.from({ length: 42 }, (_, i) => addDays(gridStart, i));
  const prev = addDays(first, -1).slice(0, 7), next = addDays(first, 32).slice(0, 7);

  const rows = must(await db.from("schedules").select("id, publish_at, status, board_id, boards(name), pins(id, title, updated_at, post_id)")
    .gte("publish_at", zonedToUtc(days[0], "00:00", s.tz).toISOString())
    .lt("publish_at", zonedToUtc(addDays(days[41], 1), "00:00", s.tz).toISOString())
    .order("publish_at")) as unknown as Row[];
  const byDay = new Map<string, Row[]>();
  for (const r of rows) { const d = localDate(new Date(r.publish_at), s.tz); byDay.set(d, [...(byDay.get(d) ?? []), r]); }
  const editing = rows.find((r) => r.id === sp.edit);
  const boards = editing ? must(await db.from("boards").select("id, name").order("name")) : [];
  const inMonth = days.filter((d) => d.startsWith(month) && d >= today);
  const under = inMonth.filter((d) => (byDay.get(d)?.length ?? 0) < s.daily_cap).length;
  const back = `/calendar?m=${month}`;

  return (
    <>
      <div className="head">
        <div className="stack" style={{ gap: 4 }}>
          <h1>{fmt(first + "T12:00:00Z", "UTC", { month: "long", year: "numeric" })}</h1>
          <span className="muted">Target {s.daily_cap} a day · {rows.filter((r) => r.status !== "failed").length} pins this view · {under} days left this month under target</span>
        </div>
        <div className="row">
          <Link className="btn" href={`/calendar?m=${prev}`} aria-label="Previous month">‹</Link>
          <Link className="btn" href="/calendar">Today</Link>
          <Link className="btn" href={`/calendar?m=${next}`} aria-label="Next month">›</Link>
        </div>
      </div>
      <Flash sp={sp} />
      <div className="split">
        <section className="card" style={{ overflow: "hidden" }} aria-label="Month">
          <div className="cal small muted" style={{ borderBottom: "1px solid var(--rule)" }}>
            {["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map((d, i) => <div key={d} className={i > 4 ? "we" : ""} style={{ minHeight: 0 }}>{d}</div>)}
          </div>
          <div className="cal">
            {days.map((d, i) => {
              const items = byDay.get(d) ?? [];
              const live = items.filter((r) => r.status !== "failed").length;
              return (
                <div key={d} className={[i % 7 > 4 ? "we" : "", d === today ? "today" : "", d.startsWith(month) ? "" : "out"].join(" ")}>
                  <div className="row small" style={{ justifyContent: "space-between" }}>
                    <span style={{ fontWeight: d === today ? 700 : 400 }}>{Number(d.slice(8))}</span>
                    {d.startsWith(month) && d >= today ? <span className="muted num">{live}/{s.daily_cap}</span> : null}
                  </div>
                  <div className="pins">
                    {items.map((r) => (
                      <Link key={r.id} className={`p ${r.status}`} href={`${back}&edit=${r.id}`} title={`${fmt(r.publish_at, s.tz, { hour: "2-digit", minute: "2-digit", hourCycle: "h23" })} · ${r.boards.name} · ${r.pins.title} (${r.status})`}>
                        <img className="thumb" src={pinImagePath(r.pins)} alt={`${r.pins.title}, ${r.status}`} />
                      </Link>
                    ))}
                  </div>
                </div>
              );
            })}
          </div>
        </section>
        <aside className="stack">
          {editing ? (
            <form action={reschedule} className="card pad stack">
              <input type="hidden" name="schedule_id" value={editing.id} /><input type="hidden" name="back" value={back} />
              <img src={pinImagePath(editing.pins)} alt="" style={{ width: 160, aspectRatio: "2/3", borderRadius: 8 }} />
              <strong>{editing.pins.title}</strong>
              <span><span className={`tag ${editing.status}`}>{editing.status}</span> {fmt(editing.publish_at, s.tz)}</span>
              {editing.status === "scheduled" || editing.status === "failed" ? (
                <>
                  <div className="row">
                    <input type="date" name="date" aria-label="Date" defaultValue={localDate(new Date(editing.publish_at), s.tz)} />
                    <input type="time" name="time" aria-label="Time" defaultValue={fmt(editing.publish_at, s.tz, { hour: "2-digit", minute: "2-digit", hourCycle: "h23" })} />
                  </div>
                  <label className="field">Board
                    <select name="board_id" defaultValue={editing.board_id}>{boards.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}</select>
                  </label>
                  <div className="row">
                    <Submit className="btn primary">Move</Submit>
                    <Submit className="btn ghost" formAction={unschedule}>Remove</Submit>
                    <Link className="btn ghost" href={`/studio/${editing.pins.post_id}`}>Edit pin</Link>
                  </div>
                </>
              ) : null}
            </form>
          ) : <p className="muted" style={{ margin: 0 }}>Select a pin to move it to another day, time or board.</p>}
          <p className="small muted" style={{ margin: 0 }}>Green outline: published. Red outline: failed. Days count only pins still going out.</p>
        </aside>
      </div>
    </>
  );
}
