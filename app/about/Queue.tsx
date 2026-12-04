"use client";
import { useState } from "react";
import { plan } from "@/lib/distribute.ts";
import { fmt } from "@/lib/time.ts";

export type QPin = { id: string; title: string; postId: string };
export type QPlaced = QPin & { boardId: string; at: string };
export type QSetup = {
  nowIso: string; tz: string; slots: string[]; dailyCap: number; minGapDays: number;
  boards: Record<string, string>; postBoards: Record<string, string[]>; posts: Record<string, { title: string; url: string }>;
};

/** The live part of the About page: tick a draft and the app's real scheduler (lib/distribute.ts) gives it a board and a slot. */
export function Queue({ setup, placed: initial, drafts }: { setup: QSetup; placed: QPlaced[]; drafts: QPin[] }) {
  const [placed, setPlaced] = useState(initial);
  const [open, setOpen] = useState(drafts[0]?.id ?? initial[0]?.id);
  const [fresh, setFresh] = useState<string | null>(null);
  const [said, setSaid] = useState("");
  const now = Date.parse(setup.nowIso);
  const time = (at: string) => fmt(at, setup.tz, { weekday: "short", hour: "2-digit", minute: "2-digit", hourCycle: "h23" });

  function toggle(pin: QPin, on: boolean) {
    if (!on) {
      setPlaced((p) => p.filter((x) => x.id !== pin.id));
      setSaid(`${pin.title}: back to draft, not scheduled.`);
      return;
    }
    const [spot] = plan({
      pins: [{ id: pin.id, postId: pin.postId }],
      boards: setup.postBoards[pin.postId].map((id) => ({ id, dailyCap: 1 })),
      existing: placed.map((p) => ({ boardId: p.boardId, postId: p.postId, at: new Date(p.at) })),
      tz: setup.tz, slots: setup.slots, dailyCap: setup.dailyCap, minGapDays: setup.minGapDays, from: new Date(now),
    });
    if (!spot) { setSaid(`${pin.title}: no free board or slot in the next 90 days.`); return; }
    const row = { ...pin, boardId: spot.boardId, at: spot.at.toISOString() };
    setPlaced((p) => [...p, row]);
    setFresh(pin.id);
    setOpen(pin.id);
    setSaid(`${pin.title}: scheduled for ${time(row.at)} on ${setup.boards[row.boardId]}.`);
  }

  const placedIds = new Set(placed.map((p) => p.id));
  const rows: (QPin & Partial<QPlaced>)[] = [
    ...[...placed].sort((a, b) => a.at.localeCompare(b.at)),
    ...drafts.filter((d) => !placedIds.has(d.id)),
  ];

  return (
    <>
      <ol className="rows" data-ui>
        {rows.map((r) => {
          const draft = !r.at;
          const done = !draft && Date.parse(r.at!) <= now;
          const isOpen = r.id === open;
          const tickable = drafts.some((d) => d.id === r.id);
          const post = setup.posts[r.postId];
          return (
            <li key={r.id} className={`qrow${isOpen ? " is-open" : ""}${fresh === r.id ? " just-placed" : ""}`}>
              <div className="line">
                <button className="open" aria-expanded={isOpen} aria-controls={`d-${r.id}`} onClick={() => setOpen(r.id)}>
                  <span className="n">{r.title}</span>
                  <span className="b">{draft ? "Board not chosen yet" : setup.boards[r.boardId!]}</span>
                  <span className="t">{draft ? "No time yet" : time(r.at!)}</span>
                </button>
                {tickable && !done ? (
                  <label className={`s ${draft ? "draft" : "scheduled"}`}>
                    <input type="checkbox" checked={!draft} onChange={(e) => toggle(r, e.target.checked)} />
                    {draft ? "Tick to schedule" : "Scheduled"}
                  </label>
                ) : (
                  <span className={`s ${done ? "published" : draft ? "draft" : "scheduled"}`}>{done ? "Published" : draft ? "Draft" : "Scheduled"}</span>
                )}
              </div>
              {isOpen ? (
                <div className="detail" id={`d-${r.id}`}>
                  <p>{draft
                    ? "A draft. It has no board and no time, and Pinterest never sees it until it is ticked."
                    : done ? "Published to Pinterest at its slot and logged in History with its Pinterest link."
                    : "Ticked by the owner. Boardcast Studio publishes it at this time unless it is moved or unticked."}</p>
                  <dl>
                    <dt>Links to</dt><dd>{post.url}</dd>
                    <dt>Article</dt><dd>{post.title}</dd>
                    <dt>Board</dt><dd>{draft ? "Chosen when ticked: a board this article isn’t on yet" : setup.boards[r.boardId!]}</dd>
                  </dl>
                </div>
              ) : null}
            </li>
          );
        })}
      </ol>
      <p className="small" role="status" aria-live="polite" style={{ color: "#d1d5db", padding: "0 16px", minHeight: "1.5em" }}>{said}</p>
    </>
  );
}
