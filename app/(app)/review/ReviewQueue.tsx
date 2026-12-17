"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { deletePin, schedule } from "@/app/actions.ts";
import { Submit } from "@/components/Submit.tsx";
import type { BoardOpt } from "@/components/PinDialog.tsx";

type P = { id: string; src: string; title: string; description: string; alt: string; postId: string; postTitle: string; url: string };

export function ReviewQueue({ pins, boards, skipped: initial }: { pins: P[]; boards: BoardOpt[]; skipped: string[] }) {
  const router = useRouter();
  const [at, setAt] = useState(0);
  const [skipped, setSkipped] = useState(initial);
  // The two checks are about the person's own content and links: once ticked they stay ticked while going through the queue
  const [rights, setRights] = useState(false);
  const [link, setLink] = useState(false);
  const scheduleForm = useRef<HTMLFormElement>(null);
  const deleteForm = useRef<HTMLFormElement>(null);
  // After a schedule or delete the list comes back without that pin and with skipped ones at the end: start from the top
  useEffect(() => setAt(0), [pins]);
  const p = pins[at];
  const back = (extra: string[] = []) => { const s = [...new Set([...skipped, ...extra])].join(","); return s ? `/review?skip=${s}` : "/review"; };
  const skip = () => { if (!p) return; setSkipped((s) => [...new Set([...s, p.id])]); setAt((i) => i + 1); };

  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (!p || e.metaKey || e.ctrlKey || e.altKey || (e.target instanceof HTMLElement && e.target.closest("input:not([type=checkbox]), textarea, select"))) return;
      const k = e.key.toLowerCase();
      if (k === "s") { e.preventDefault(); scheduleForm.current?.requestSubmit(); }
      else if (k === "arrowright" || k === "k") { e.preventDefault(); skip(); }
      else if (k === "arrowleft" || k === "j") { e.preventDefault(); setAt((i) => Math.max(0, i - 1)); }
      else if (k === "d") { e.preventDefault(); if (confirm(`Delete “${p.title}”?`)) deleteForm.current?.requestSubmit(); }
      else if (k === "e") { e.preventDefault(); router.push(`/studio/${p.postId}?pin=${p.id}`); }
    };
    addEventListener("keydown", key);
    return () => removeEventListener("keydown", key);
  });

  if (!p) return (
    <section className="card pad stack" style={{ gap: 12, alignItems: "flex-start" }}>
      <h2>{pins.length ? "You’ve been through every waiting pin." : "No pins are waiting for review."}</h2>
      <div className="row">
        {pins.length ? <button type="button" className="btn primary" onClick={() => setAt(0)}>Start again with the skipped ones</button> : null}
        <Link className="btn" href="/calendar">Calendar</Link>
        <Link className="btn" href="/create">Create pins</Link>
      </div>
    </section>
  );

  return (
    <section className="card pad review" aria-live="polite">
      <img className="review-img" src={p.src} alt="" />
      <div className="stack" style={{ gap: 14, minWidth: 0 }}>
        <div className="row" style={{ justifyContent: "space-between" }}>
          <span className="label">Pin {at + 1} of {pins.length}</span>
          <span className="row" style={{ gap: 6 }}>
            <button type="button" className="btn sm" onClick={() => setAt((i) => Math.max(0, i - 1))} disabled={!at}>← Back</button>
            <button type="button" className="btn sm" onClick={skip}>Skip →</button>
          </span>
        </div>
        <h2 style={{ fontSize: 22, lineHeight: 1.3 }}>{p.title}</h2>
        <p className="small muted">From <a href={p.url} target="_blank" rel="noreferrer">{p.postTitle}</a></p>
        {p.description ? <p style={{ whiteSpace: "pre-line" }}>{p.description}</p> : null}
        {p.alt ? <p className="small muted"><strong>Alt text:</strong> {p.alt}</p> : null}

        <form ref={scheduleForm} action={schedule} className="stack" style={{ gap: 10 }}>
          <input type="hidden" name="post_id" value={p.postId} /><input type="hidden" name="pin_ids" value={p.id} />
          <input type="hidden" name="mode" value="auto" /><input type="hidden" name="back" value={back()} />
          <label className="field">Board
            <select name="board_ids" defaultValue="" key={p.id}><option value="">Best match for this article</option>{boards.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}</select>
          </label>
          <label className="check"><input type="checkbox" name="confirm_rights" checked={rights} onChange={(e) => setRights(e.target.checked)} required /><span>I own, or have permission to publish, this content and its photos.</span></label>
          <label className="check"><input type="checkbox" name="confirm_link" checked={link} onChange={(e) => setLink(e.target.checked)} required /><span>I opened the article link: it works and matches this pin.</span></label>
          <div className="row">
            <Submit className="btn primary" pending="Scheduling…">Schedule in the next free slot</Submit>
            <Link className="btn" href={`/studio/${p.postId}?pin=${p.id}`}>Edit in Studio</Link>
          </div>
        </form>
        <form ref={deleteForm} action={deletePin}>
          <input type="hidden" name="post_id" value={p.postId} /><input type="hidden" name="pin_id" value={p.id} /><input type="hidden" name="back" value={back()} />
          <Submit className="btn danger sm" pending="Deleting…" onClick={(e) => { if (!confirm(`Delete “${p.title}”?`)) e.preventDefault(); }}>Delete this pin</Submit>
        </form>
      </div>
    </section>
  );
}
