"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useOptimistic, useRef, useState, useTransition } from "react";
import { reschedule, schedule } from "@/app/actions.ts";
import { Submit } from "@/components/Submit.tsx";
import { Modal, PinDialog, movable, type BoardOpt } from "@/components/PinDialog.tsx";
import type { Item } from "@/lib/pinitem.ts";

type Day = { d: string; href: string; label: string; className: string; current: boolean; count?: string; items: Item[] };
export type Draft = { id: string; src: string; title: string; postId: string; postTitle: string; url: string };
type Grab = { src: string; x: number; y: number; on: boolean; ghost?: HTMLImageElement; ok: (d: string) => boolean; drop: (d: string) => void };

/** Month grid, pins waiting to be scheduled, and the selected day. Click a pin for details; drag a pin to a day to move or schedule it. */
export function CalendarGrid({ header, days, drafts, draftCount, today, nowHm, slots, back, boards, selectedLabel, openId }: {
  header: React.ReactNode; days: Day[]; drafts: Draft[]; draftCount: number; today: string; nowHm: string; slots: string[]; back: string;
  boards: BoardOpt[]; selectedLabel: string; openId?: string;
}) {
  const router = useRouter();
  const [, start] = useTransition();
  const [moved, move] = useOptimistic<Record<string, string>, [string, string]>({}, (m, [id, d]) => ({ ...m, [id]: d }));
  const all = days.flatMap((x) => x.items);
  const [open, setOpen] = useState<Item | null>(() => all.find((it) => it.id === openId) ?? null);
  const [placing, setPlacing] = useState<{ draft: Draft; date: string } | null>(null);
  const [over, setOver] = useState<string | null>(null);
  const drag = useRef<Grab | null>(null);
  const dragged = useRef(false); // a drag ends with a click on the same button: that click must not open a dialog

  const dayAt = (x: number, y: number) => (document.elementFromPoint(x, y)?.closest("[data-day]") as HTMLElement | null)?.dataset.day ?? null;
  // A scheduled pin may land on a later day, or later today if its time is still ahead (an earlier time would publish it at once)
  const canMove = (it: Item) => (d: string) => d !== it.date && (d > today || (d === today && it.time > nowHm));
  const moveTo = (it: Item) => (d: string) => {
    const fd = new FormData();
    for (const [k, v] of Object.entries({ schedule_id: it.id, date: d, time: it.time, board_id: it.board, back })) fd.set(k, v);
    start(async () => { move([it.id, d]); await reschedule(fd); });
  };

  const grabProps = (src: string, ok: (d: string) => boolean, drop: (d: string) => void) => ({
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
      const d = dayAt(e.clientX, e.clientY);
      setOver(d && g.ok(d) ? d : null);
    },
    onPointerUp: (e: React.PointerEvent<HTMLButtonElement>) => {
      const g = drag.current;
      drag.current = null;
      setOver(null);
      if (!g?.on) return;
      dragged.current = true;
      g.ghost?.remove();
      const d = dayAt(e.clientX, e.clientY);
      if (d && g.ok(d)) g.drop(d);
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

  const placed = days.map((x) => ({ ...x, items: all.filter((it) => (moved[it.id] ?? it.date) === x.d) }));
  const selected = placed.find((x) => x.current);
  const tomorrow = new Date(Date.parse(today + "T12:00:00Z") + 86_400_000).toISOString().slice(0, 10);

  return (
    <div className="split">
      <section className="card pad" aria-labelledby="month-h">
        {header}
        <div className="cal">
          {["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map((d) => <div key={d} className="dow">{d}</div>)}
          {placed.map((x) => (
            <div key={x.d} data-day={x.d} aria-current={x.current ? "date" : undefined}
              className={`${x.className}${over === x.d ? " drop" : ""}`} onClick={() => router.push(x.href, { scroll: false })}>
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
        <p className="small muted" style={{ marginTop: 14 }}>Click a pin for its details. Drag a scheduled pin to another day to move it (same time and board), or drag a waiting pin onto a day to schedule it. Green ring: published. Red ring: failed. The count is pins still going out against your daily aim.</p>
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
                    {...grabProps(d.src, (day) => day >= today, (day) => setPlacing({ draft: d, date: day }))}
                    onClick={click(() => setPlacing({ draft: d, date: tomorrow }))}>
                    <img className="thumb" src={d.src} alt="" draggable={false} />
                  </button>
                ))}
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
      {placing ? <PlaceDialog key={placing.draft.id} {...placing} slots={slots} today={today} nowHm={nowHm} boards={boards} back={back} onClose={() => setPlacing(null)} /> : null}
    </div>
  );
}

/** Schedules a waiting pin: day (from the drop), time (first daily slot still ahead), board (best match unless picked), and the two publishing checks. */
function PlaceDialog({ draft, date: dropped, slots, today, nowHm, boards, back, onClose }: {
  draft: Draft; date: string; slots: string[]; today: string; nowHm: string; boards: BoardOpt[]; back: string; onClose: () => void;
}) {
  const [date, setDate] = useState(dropped);
  const sorted = [...slots].sort();
  const time = sorted.find((t) => date > today || t > nowHm) ?? sorted[0] ?? "12:00";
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
