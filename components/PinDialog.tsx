"use client";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { publishNow, reschedule, unschedule } from "@/app/actions.ts";
import { Submit } from "@/components/Submit.tsx";
import type { Item } from "@/lib/pinitem.ts";

export type BoardOpt = { id: string; name: string };
export const movable = (it: Item) => it.status === "scheduled" || it.status === "failed";

/** Native modal: Escape, ✕ or a click on the backdrop closes it. */
export function Modal({ label, onClose, children }: { label: string; onClose: () => void; children: React.ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => { ref.current?.showModal(); }, []);
  return (
    <dialog ref={ref} className="pin-dialog" aria-label={label} onClose={onClose}
      onClick={(e) => { if (e.target === e.currentTarget) ref.current?.close(); }}>
      <button type="button" className="btn sm ghost pin-dialog-close" onClick={() => ref.current?.close()} aria-label="Close">✕</button>
      {children}
    </dialog>
  );
}

/** A scheduled, published or failed pin: its details, and for pins still to go out, move, publish now or remove. */
export function PinDialog({ it, boards, back, today, onClose }: { it: Item; boards: BoardOpt[]; back: string; today: string; onClose: () => void }) {
  const [date, setDate] = useState(it.date < today ? today : it.date);
  const shift = (n: number) => { const t = new Date(date + "T12:00:00Z"); t.setUTCDate(t.getUTCDate() + n); setDate(t.toISOString().slice(0, 10)); };

  return (
    <Modal label={it.title} onClose={onClose}>
      <div className="pin-dialog-body">
        <img className="pin-dialog-img" src={it.src} alt="" />
        <div className="stack" style={{ gap: 14, minWidth: 0 }}>
          <h2 style={{ fontSize: 20, lineHeight: 1.3, paddingRight: 36 }}>{it.title}</h2>
          <div className="row" style={{ gap: 8 }}><span className={`tag ${it.status}`}>{it.status}</span><span className="small muted">{it.boardName}</span></div>
          <dl className="pin-facts">
            <dt>Scheduled</dt><dd>{it.when}</dd>
            {it.publishedWhen ? <><dt>Published</dt><dd>{it.publishedWhen}</dd></> : null}
            <dt>Links to</dt><dd><a href={it.url} target="_blank" rel="noreferrer">{it.url.replace(/^https?:\/\//, "")}</a></dd>
          </dl>
          {it.error ? <p className="small" role="alert" style={{ color: "var(--negative)" }}>{it.error}</p> : null}
          {it.description ? <p className="small muted" style={{ whiteSpace: "pre-line" }}>{it.description}</p> : null}
          {it.alt ? <p className="small muted"><strong>Alt text:</strong> {it.alt}</p> : null}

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
                <Submit className="btn" formAction={publishNow} pending="Publishing…">{it.status === "failed" ? "Retry now" : "Publish now"}</Submit>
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
    </Modal>
  );
}

/** Any list row that opens the pin dialog: server pages pass the row's content as children. */
export function PinButton({ it, boards, back, today, className, children }: { it: Item; boards: BoardOpt[]; back: string; today: string; className?: string; children: React.ReactNode }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" className={className ?? "pin-open"} onClick={() => setOpen(true)} aria-haspopup="dialog">{children}</button>
      {open ? <PinDialog it={it} boards={boards} back={back} today={today} onClose={() => setOpen(false)} /> : null}
    </>
  );
}
