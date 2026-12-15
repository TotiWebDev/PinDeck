"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useOptimistic, useRef, useState, useTransition } from "react";
import { publishNow, reschedule, unschedule } from "@/app/actions.ts";
import { Submit } from "@/components/Submit.tsx";

export type Item = {
  id: string; src: string; status: string; date: string; time: string; when: string; board: string; boardName: string;
  title: string; description: string; url: string; postId: string; error: string | null; pinUrl: string | null; publishedWhen: string | null;
};
type Day = { d: string; href: string; label: string; className: string; current: boolean; count?: string; items: Item[] };

const movable = (it: Item) => it.status === "scheduled" || it.status === "failed";

/** Month grid and the selected day's list. Click a pin for its details; drag a scheduled or failed pin to another day (same time and board). */
export function CalendarGrid({ header, days, today, nowHm, back, boards, selectedLabel, openId }: {
  header: React.ReactNode; days: Day[]; today: string; nowHm: string; back: string; boards: { id: string; name: string }[]; selectedLabel: string; openId?: string;
}) {
  const router = useRouter();
  const [, start] = useTransition();
  const [moved, move] = useOptimistic<Record<string, string>, [string, string]>({}, (m, [id, d]) => ({ ...m, [id]: d }));
  const all = days.flatMap((x) => x.items);
  const [open, setOpen] = useState<Item | null>(() => all.find((it) => it.id === openId) ?? null);
  const [over, setOver] = useState<string | null>(null);
  const drag = useRef<{ it: Item; x: number; y: number; on: boolean; ghost?: HTMLImageElement } | null>(null);
  const dragged = useRef(false); // a drag ends with a click on the same button: that click must not open the details

  // A pin may land on a later day, or later today if its time is still ahead (an earlier time would publish it at once)
  const canDrop = (it: Item, d: string) => d !== it.date && (d > today || (d === today && it.time > nowHm));
  const dayAt = (x: number, y: number) => (document.elementFromPoint(x, y)?.closest("[data-day]") as HTMLElement | null)?.dataset.day ?? null;

  const down = (e: React.PointerEvent<HTMLButtonElement>, it: Item) => {
    dragged.current = false;
    if (e.button !== 0 || !movable(it)) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    drag.current = { it, x: e.clientX, y: e.clientY, on: false };
  };
  const moveTo = (e: React.PointerEvent<HTMLButtonElement>) => {
    const g = drag.current;
    if (!g) return;
    if (!g.on && Math.hypot(e.clientX - g.x, e.clientY - g.y) > 6) {
      g.on = true;
      g.ghost = Object.assign(document.createElement("img"), { src: g.it.src, className: "cal-ghost", alt: "" });
      document.body.append(g.ghost);
    }
    if (!g.on) return;
    g.ghost!.style.transform = `translate(${e.clientX - 20}px, ${e.clientY - 30}px)`;
    const d = dayAt(e.clientX, e.clientY);
    setOver(d && canDrop(g.it, d) ? d : null);
  };
  const up = (e: React.PointerEvent<HTMLButtonElement>) => {
    const g = drag.current;
    drag.current = null;
    setOver(null);
    if (!g?.on) return;
    dragged.current = true;
    g.ghost?.remove();
    const d = dayAt(e.clientX, e.clientY);
    if (!d || !canDrop(g.it, d)) return;
    const fd = new FormData();
    for (const [k, v] of Object.entries({ schedule_id: g.it.id, date: d, time: g.it.time, board_id: g.it.board, back })) fd.set(k, v);
    start(async () => { move([g.it.id, d]); await reschedule(fd); });
  };
  useEffect(() => () => drag.current?.ghost?.remove(), []);

  const thumb = (it: Item) => (
    <button key={it.id} type="button" className={`thumb-btn${movable(it) ? " grab" : ""}`} aria-label={`${it.time} ${it.title} (${it.status})`}
      title={movable(it) ? `${it.title}: click for details, drag to another day` : it.title}
      onPointerDown={(e) => down(e, it)} onPointerMove={moveTo} onPointerUp={up} onPointerCancel={() => { drag.current?.ghost?.remove(); drag.current = null; setOver(null); }}
      onClick={(e) => { e.stopPropagation(); if (dragged.current) dragged.current = false; else setOpen(it); }}>
      <img className={`thumb ${it.status}`} src={it.src} alt="" draggable={false} />
    </button>
  );

  const placed = days.map((x) => ({ ...x, items: all.filter((it) => (moved[it.id] ?? it.date) === x.d) }));
  const selected = placed.find((x) => x.current);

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
      <p className="small muted" style={{ marginTop: 14 }}>Click a pin for its details. Drag a scheduled pin to another day to move it (same time and board). Green ring: published. Red ring: failed. The count is pins still going out against your daily aim.</p>
      </section>

      <aside className="stack sticky">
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
        ) : <p className="muted">No pins on this day. <Link href="/posts?filter=review">Pins to review</Link></p>}
      </section>
      </aside>

      {open ? <PinDialog key={open.id} it={open} boards={boards} back={back} today={today} onClose={() => setOpen(null)} /> : null}
    </div>
  );
}

function PinDialog({ it, boards, back, today, onClose }: { it: Item; boards: { id: string; name: string }[]; back: string; today: string; onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  const [date, setDate] = useState(it.date);
  useEffect(() => { ref.current?.showModal(); }, []);
  const shift = (n: number) => { const t = new Date(date + "T12:00:00Z"); t.setUTCDate(t.getUTCDate() + n); setDate(t.toISOString().slice(0, 10)); };

  return (
    <dialog ref={ref} className="pin-dialog" aria-labelledby="pin-dialog-h" onClose={onClose}
      onClick={(e) => { if (e.target === e.currentTarget) ref.current?.close(); }}>
      <button type="button" className="btn sm ghost pin-dialog-close" onClick={() => ref.current?.close()} aria-label="Close">✕</button>
      <div className="pin-dialog-body">
        <img className="pin-dialog-img" src={it.src} alt="" />
        <div className="stack" style={{ gap: 14, minWidth: 0 }}>
          <h2 id="pin-dialog-h" style={{ fontSize: 20, lineHeight: 1.3, paddingRight: 36 }}>{it.title}</h2>
          <div className="row" style={{ gap: 8 }}><span className={`tag ${it.status}`}>{it.status}</span><span className="small muted">{it.boardName}</span></div>
          <dl className="pin-facts">
            <dt>Scheduled</dt><dd>{it.when}</dd>
            {it.publishedWhen ? <><dt>Published</dt><dd>{it.publishedWhen}</dd></> : null}
            <dt>Links to</dt><dd><a href={it.url} target="_blank" rel="noreferrer">{it.url.replace(/^https?:\/\//, "")}</a></dd>
          </dl>
          {it.error ? <p className="small" role="alert" style={{ color: "var(--negative)" }}>{it.error}</p> : null}
          {it.description ? <p className="small muted" style={{ whiteSpace: "pre-line" }}>{it.description}</p> : null}

          {movable(it) ? (
            <form action={reschedule} className="stack" style={{ gap: 10 }}>
              <input type="hidden" name="schedule_id" value={it.id} /><input type="hidden" name="back" value={back} />
              <div className="grid2" style={{ gridTemplateColumns: "1fr 1fr", gap: 8 }}>
                <label className="field">Day<input type="date" name="date" value={date} min={today} onChange={(e) => setDate(e.target.value)} required /></label>
                <label className="field">Time<input type="time" name="time" defaultValue={it.time} required /></label>
              </div>
              <div className="row" style={{ gap: 6 }}>
                <button type="button" className="btn sm" onClick={() => shift(-1)} disabled={date <= today}>− 1 day</button>
                <button type="button" className="btn sm" onClick={() => shift(1)}>+ 1 day</button>
                <button type="button" className="btn sm" onClick={() => shift(7)}>+ 1 week</button>
              </div>
              <label className="field">Board
                <select name="board_id" defaultValue={it.board}>{boards.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}</select>
              </label>
              <div className="row">
                <Submit className="btn primary" pending="Saving…">Save</Submit>
                <Submit className="btn" formAction={publishNow} pending="Publishing…">Publish now</Submit>
                <Submit className="btn danger" formAction={unschedule} onClick={(e) => { if (!confirm("Remove this pin from the calendar? The pin itself stays in Studio.")) e.preventDefault(); }}>Remove</Submit>
              </div>
            </form>
          ) : null}
          <div className="row">
            <Link className="btn" href={`/studio/${it.postId}`}>Edit pin in Studio</Link>
            {it.pinUrl ? <a className="btn" href={it.pinUrl} target="_blank" rel="noreferrer">View on Pinterest</a> : null}
          </div>
        </div>
      </div>
    </dialog>
  );
}
