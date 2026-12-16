"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useOptimistic, useRef, useState, useTransition } from "react";
import { reschedule, schedule } from "@/app/actions.ts";
import { Submit } from "@/components/Submit.tsx";
import { Modal, PinDialog, movable, type BoardOpt } from "@/components/PinDialog.tsx";
import type { Item } from "@/lib/pinitem.ts";

type Day = { d: string; href: string; label: string; name: string; current: boolean; today: boolean; out: boolean; under: boolean; count?: string; items: Item[] };
export type Draft = { id: string; src: string; title: string; postId: string; postTitle: string; url: string };
/** Where a drag would land: a day, and in the week view a time too. */
type Spot = { d: string; t?: string };
type Grab = { src: string; x: number; y: number; on: boolean; ghost?: HTMLImageElement; ok: (s: Spot) => boolean; drop: (s: Spot) => void };

const HOUR = 44; // week view: px per hour
const toMin = (t: string) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5));
const toHm = (m: number) => `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;

/** Board or status filter: changes one search param and keeps the rest. */
export function FilterSelect({ name, label, value, base, options }: { name: string; label: string; value: string; base: Record<string, string>; options: [string, string][] }) {
  const router = useRouter();
  return (
    <select aria-label={label} value={value} className="sm" onChange={(e) => {
      const p = new URLSearchParams(base);
      if (e.target.value) p.set(name, e.target.value); else p.delete(name);
      p.delete("edit");
      router.push(`/calendar?${p}`, { scroll: false });
    }}>
      {options.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
    </select>
  );
}

/** Month grid, pins waiting to be scheduled, and the selected day. Click a pin for details; drag a pin to a day to move or schedule it. */
export function CalendarGrid({ view, header, days, drafts, draftCount, today, nowHm, slots, back, boards, selectedLabel, openId }: {
  view: "month" | "week"; header: React.ReactNode; days: Day[]; drafts: Draft[]; draftCount: number; today: string; nowHm: string; slots: string[]; back: string;
  boards: BoardOpt[]; selectedLabel: string; openId?: string;
}) {
  const router = useRouter();
  const [, start] = useTransition();
  const [moved, move] = useOptimistic<Record<string, Spot>, [string, Spot]>({}, (m, [id, at]) => ({ ...m, [id]: at }));
  const all = days.flatMap((x) => x.items);
  const [open, setOpen] = useState<Item | null>(() => all.find((it) => it.id === openId) ?? null);
  const [placing, setPlacing] = useState<{ draft: Draft; date: string; time?: string } | null>(null);
  const [over, setOver] = useState<Spot | null>(null);
  const drag = useRef<Grab | null>(null);
  const dragged = useRef(false); // a drag ends with a click on the same button: that click must not open a dialog

  // Week columns carry data-start (first hour shown): the pointer's height in the column is the time, snapped to 15 minutes
  const spotAt = (x: number, y: number): Spot | null => {
    const el = document.elementFromPoint(x, y)?.closest("[data-day]") as HTMLElement | null;
    if (!el) return null;
    if (el.dataset.start == null) return { d: el.dataset.day! };
    const m = Number(el.dataset.start) * 60 + ((y - el.getBoundingClientRect().top) / HOUR) * 60;
    return { d: el.dataset.day!, t: toHm(Math.min(1425, Math.max(0, Math.round(m / 15) * 15))) };
  };
  // Nothing may land in the past: a time already gone today would publish at once
  const future = (d: string, t?: string) => d > today || (d === today && (!t || t > nowHm));
  const canMove = (it: Item) => ({ d, t = it.time }: Spot) => (d !== it.date || t !== it.time) && future(d, t);
  const moveTo = (it: Item) => ({ d, t = it.time }: Spot) => {
    const fd = new FormData();
    for (const [k, v] of Object.entries({ schedule_id: it.id, date: d, time: t, board_id: it.board, back })) fd.set(k, v);
    start(async () => { move([it.id, { d, t }]); await reschedule(fd); });
  };

  const grabProps = (src: string, ok: (s: Spot) => boolean, drop: (s: Spot) => void) => ({
    onPointerDown: (e: React.PointerEvent<HTMLButtonElement>) => {
      dragged.current = false;
      if (e.button !== 0) return;
      e.currentTarget.setPointerCapture(e.pointerId);
      drag.current = { src, x: e.clientX, y: e.clientY, on: false, ok, drop };
    },
    onPointerMove: (e: React.PointerEvent<HTMLButtonElement>) => {
      const g = drag.current;
      if (!g) return;
      if (!g.on && Math.hypot(e.clientX - g.x, e.clientY - g.y) > 6) {
        g.on = true;
        g.ghost = Object.assign(document.createElement("img"), { src: g.src, className: "cal-ghost", alt: "" });
        document.body.append(g.ghost);
      }
      if (!g.on) return;
      g.ghost!.style.transform = `translate(${e.clientX - 20}px, ${e.clientY - 30}px)`;
      const at = spotAt(e.clientX, e.clientY);
      setOver(at && g.ok(at) ? at : null);
    },
    onPointerUp: (e: React.PointerEvent<HTMLButtonElement>) => {
      const g = drag.current;
      drag.current = null;
      setOver(null);
      if (!g?.on) return;
      dragged.current = true;
      g.ghost?.remove();
      const at = spotAt(e.clientX, e.clientY);
      if (at && g.ok(at)) g.drop(at);
    },
    onPointerCancel: () => { drag.current?.ghost?.remove(); drag.current = null; setOver(null); },
  });
  useEffect(() => () => drag.current?.ghost?.remove(), []);
  const click = (fn: () => void) => (e: React.MouseEvent) => { e.stopPropagation(); if (dragged.current) dragged.current = false; else fn(); };

  const thumb = (it: Item) => (
    <button key={it.id} type="button" className={`thumb-btn${movable(it) ? " grab" : ""}`} aria-label={`${it.time} ${it.title} (${it.status})`}
      title={movable(it) ? `${it.title}: click for details, drag to another day` : it.title}
      {...(movable(it) ? grabProps(it.src, canMove(it), moveTo(it)) : {})} onClick={click(() => setOpen(it))}>
      <img className={`thumb ${it.status}`} src={it.src} alt="" draggable={false} />
    </button>
  );

  const weekPin = (it: Item) => (
    <button type="button" className={`week-pin ${it.status}${movable(it) ? " grab" : ""}`} aria-label={`${it.time} ${it.title} (${it.status})`}
      title={movable(it) ? `${it.title}: click for details, drag to change day or time` : it.title}
      {...(movable(it) ? grabProps(it.src, canMove(it), moveTo(it)) : {})} onClick={click(() => setOpen(it))}>
      <img className={`thumb ${it.status}`} src={it.src} alt="" draggable={false} />
      <span className="week-pin-text"><b>{it.time}</b> {it.title}</span>
    </button>
  );

  const shown = all.map((it) => (moved[it.id] ? { ...it, date: moved[it.id].d, time: moved[it.id].t ?? it.time } : it));
  const placed = days.map((x) => ({ ...x, items: shown.filter((it) => it.date === x.d).sort((a, b) => a.time.localeCompare(b.time)) }));
  const dayClass = (x: Day, base: string) => [base, x.today && "today", x.out && "out", x.under && "under", over?.d === x.d && "drop"].filter(Boolean).join(" ");
  const selected = placed.find((x) => x.current);
  const tomorrow = new Date(Date.parse(today + "T12:00:00Z") + 86_400_000).toISOString().slice(0, 10);

  return (
    <div className="split">
      <section className="card pad" aria-labelledby="month-h">
        {header}
        {view === "week" ? <Week days={placed} slots={slots} over={over} thumb={weekPin} dayClass={dayClass} /> : (
        <div className="cal">
          {["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map((d) => <div key={d} className="dow">{d}</div>)}
          {placed.map((x) => (
            <div key={x.d} data-day={x.d} aria-current={x.current ? "date" : undefined}
              className={dayClass(x, "day")} onClick={() => router.push(x.href, { scroll: false })}>
              <span className="row" style={{ justifyContent: "space-between", gap: 4 }}>
                <Link className="d" href={x.href} scroll={false} aria-label={x.label} onClick={(e) => e.stopPropagation()}>{Number(x.d.slice(8))}</Link>
                {x.count ? <span className="c">{x.count}</span> : null}
              </span>
              <span className="pins">
                {x.items.slice(0, 6).map(thumb)}
                {x.items.length > 6 ? <span className="c">+{x.items.length - 6}</span> : null}
              </span>
            </div>
          ))}
        </div>
        )}
        <p className="small muted" style={{ marginTop: 14 }}>
          {view === "week" ? "Click a pin for its details. Drag a pin up or down to change its time, sideways to change its day, or drag a waiting pin to a day and time. Dashed lines are your daily slots." : "Click a pin for its details. Drag a scheduled pin to another day to move it (same time and board), or drag a waiting pin onto a day to schedule it."}
          {" "}Green ring: published. Red ring: failed. Tinted days are under your daily aim.
        </p>
      </section>

      <aside className="stack sticky">
        <section className="card pad" aria-labelledby="tray-h">
          <div className="card-head" style={{ marginBottom: 10 }}>
            <h2 id="tray-h">Waiting to be scheduled</h2>
            <span className="chip">{draftCount}</span>
          </div>
          {drafts.length ? (
            <>
              <div className="tray">
                {drafts.map((d) => (
                  <button key={d.id} type="button" className="thumb-btn grab" title={`${d.title}: drag onto a day, or click to pick one`} aria-label={`Schedule ${d.title}`}
                    {...grabProps(d.src, (at) => future(at.d, at.t), (at) => setPlacing({ draft: d, date: at.d, time: at.t }))}
                    onClick={click(() => setPlacing({ draft: d, date: tomorrow }))}>
                    <img className="thumb" src={d.src} alt="" draggable={false} />
                  </button>
                ))}
              </div>
              <div className="row" style={{ gap: 6, marginTop: 12 }}>
                <Link className="btn sm primary" href="/calendar/fill">Fill the calendar</Link>
                <Link className="btn sm" href="/review">Review one by one</Link>
              </div>
              <p className="small muted" style={{ marginTop: 10 }}>Drag a pin onto a day, or click it to pick a day.{draftCount > drafts.length ? <> Showing the newest {drafts.length}. <Link href="/posts?filter=review">See all</Link></> : null}</p>
            </>
          ) : <p className="muted">Every pin is scheduled. <Link href="/create">Create pins</Link> from an article.</p>}
        </section>

        <section className="card pad" aria-labelledby="day-h">
          <p className="label">Selected day</p>
          <h2 id="day-h" style={{ margin: "4px 0 12px" }}>{selectedLabel}</h2>
          {selected?.items.length ? (
            <div className="list">
              {selected.items.map((it) => (
                <button key={it.id} type="button" className="listrow cal-row" onClick={() => setOpen(it)}>
                  <span className="time">{it.time}</span>
                  <img className="thumb" src={it.src} alt="" />
                  <span className="grow stack" style={{ gap: 4 }}><span style={{ fontWeight: 600, lineHeight: 1.3 }}>{it.title}</span><span className="small muted">{it.boardName}</span><span><span className={`tag ${it.status}`}>{it.status}</span></span></span>
                </button>
              ))}
            </div>
          ) : <p className="muted">No pins on this day.</p>}
        </section>
      </aside>

      {open ? <PinDialog key={open.id} it={open} boards={boards} back={back} today={today} onClose={() => setOpen(null)} /> : null}
      {placing ? <PlaceDialog key={placing.draft.id + placing.date + placing.time} {...placing} slots={slots} today={today} nowHm={nowHm} boards={boards} back={back} onClose={() => setPlacing(null)} /> : null}
    </div>
  );
}

/** Schedules a waiting pin: day (from the drop), time (first daily slot still ahead), board (best match unless picked), and the two publishing checks. */
function PlaceDialog({ draft, date: dropped, time: picked, slots, today, nowHm, boards, back, onClose }: {
  draft: Draft; date: string; time?: string; slots: string[]; today: string; nowHm: string; boards: BoardOpt[]; back: string; onClose: () => void;
}) {
  const [date, setDate] = useState(dropped);
  const sorted = [...slots].sort();
  const time = (date === dropped && picked) || (sorted.find((t) => date > today || t > nowHm) ?? sorted[0] ?? "12:00");
  return (
    <Modal label={`Schedule ${draft.title}`} onClose={onClose}>
      <div className="pin-dialog-body">
        <img className="pin-dialog-img" src={draft.src} alt="" />
        <form action={schedule} className="stack" style={{ gap: 12, minWidth: 0 }}>
          <input type="hidden" name="post_id" value={draft.postId} /><input type="hidden" name="pin_ids" value={draft.id} />
          <input type="hidden" name="mode" value="at" /><input type="hidden" name="back" value={back} />
          <div>
            <p className="label">Schedule pin</p>
            <h2 style={{ fontSize: 20, lineHeight: 1.3, paddingRight: 36, marginTop: 4 }}>{draft.title}</h2>
            <p className="small muted" style={{ marginTop: 4 }}>From <a href={draft.url} target="_blank" rel="noreferrer">{draft.postTitle}</a></p>
          </div>
          <div className="grid2" style={{ gridTemplateColumns: "1fr 1fr", gap: 8 }}>
            <label className="field">Day<input type="date" name="date" value={date} min={today} onChange={(e) => setDate(e.target.value)} required /></label>
            <label className="field">Time<input key={time} type="time" name="time" defaultValue={time} required /></label>
          </div>
          <label className="field">Board
            <select name="board_ids" defaultValue=""><option value="">Best match for this article</option>{boards.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}</select>
          </label>
          <fieldset className="stack" style={{ gap: 8, border: 0, padding: 0, margin: 0 }}>
            <legend className="label" style={{ marginBottom: 6 }}>Publishing confirmation</legend>
            <label className="check"><input type="checkbox" name="confirm_rights" required /><span>I own, or have permission to publish, this content and its photos.</span></label>
            <label className="check"><input type="checkbox" name="confirm_link" required /><span>I opened the article link: it works and matches this pin.</span></label>
          </fieldset>
          <div className="row">
            <Submit className="btn primary" pending="Scheduling…">Add to schedule</Submit>
            <Link className="btn" href={`/studio/${draft.postId}?pin=${draft.id}`}>Edit in Studio</Link>
          </div>
        </form>
      </div>
    </Modal>
  );
}

/** One week: a column per day, an hour per row. Pins sit at their time; pins at the same time share the width. */
function Week({ days, slots, over, thumb, dayClass }: {
  days: (Day & { items: Item[] })[]; slots: string[]; over: Spot | null; thumb: (it: Item) => React.ReactNode; dayClass: (x: Day, base: string) => string;
}) {
  const hours = [...days.flatMap((x) => x.items.map((it) => it.time)), ...slots].map((t) => Number(t.slice(0, 2)));
  const start = Math.min(7, ...hours), end = Math.max(22, ...hours.map((h) => h + 1));
  const top = (t: string) => ((toMin(t) - start * 60) / 60) * HOUR;
  return (
    <div className="week" style={{ "--week-h": `${(end - start) * HOUR}px` } as React.CSSProperties}>
      <div className="week-row week-head">
        <span />
        {days.map((x) => (
          <Link key={x.d} href={x.href} scroll={false} aria-label={x.label} aria-current={x.current ? "date" : undefined} className={dayClass(x, "week-day")}>
            <span>{x.name}</span>{x.count ? <span className="c">{x.count}</span> : null}
          </Link>
        ))}
      </div>
      <div className="week-row week-body">
        <div className="week-times">{Array.from({ length: end - start }, (_, i) => <span key={i} style={{ top: i * HOUR }}>{String(start + i).padStart(2, "0")}:00</span>)}</div>
        {days.map((x) => {
          const same = (it: Item) => x.items.filter((o) => o.time === it.time);
          return (
            <div key={x.d} data-day={x.d} data-start={start} className={dayClass(x, "week-col")}>
              {slots.map((t) => <span key={t} className="week-slot" style={{ top: top(t) }} />)}
              {over?.d === x.d && over.t ? <span className="week-drop" style={{ top: top(over.t) }}>{over.t}</span> : null}
              {x.items.map((it) => {
                const group = same(it), i = group.indexOf(it);
                // shortcut: only pins at the exact same time share the width; pins minutes apart overlap, fine at a few pins a day
                return <div key={it.id} className="week-at" style={{ top: top(it.time), left: `${(i / group.length) * 100}%`, width: `${100 / group.length}%` }}>{thumb(it)}</div>;
              })}
            </div>
          );
        })}
      </div>
    </div>
  );
}
