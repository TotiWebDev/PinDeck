"use client";
import Link from "next/link";
import { useRef, useState } from "react";
import { reschedule } from "@/app/actions.ts";

type Item = { id: string; src: string; status: string; time: string; board: string; title: string };
type Day = { d: string; href: string; label: string; className: string; current: boolean; count?: string; items: Item[] };

/** The month grid. Scheduled and failed pins can be dragged to another day; they keep their time and board (the Move form does the rest). */
export function CalendarGrid({ days, today, back }: { days: Day[]; today: string; back: string }) {
  const form = useRef<HTMLFormElement>(null);
  const [over, setOver] = useState<string | null>(null);
  const [move, setMove] = useState({ id: "", date: "", time: "", board: "" });
  const dragged = useRef<Item | null>(null);

  const drop = (d: string) => {
    const it = dragged.current;
    setOver(null);
    if (!it || d < today) return;
    setMove({ id: it.id, date: d, time: it.time, board: it.board });
    setTimeout(() => form.current?.requestSubmit()); // after the hidden fields hold the new values
  };

  return (
    <>
      <form ref={form} action={reschedule} hidden>
        <input name="schedule_id" value={move.id} readOnly /><input name="date" value={move.date} readOnly />
        <input name="time" value={move.time} readOnly /><input name="board_id" value={move.board} readOnly /><input name="back" value={back} readOnly />
      </form>
      <div className="cal">
        {["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map((d) => <div key={d} className="dow">{d}</div>)}
        {days.map((x) => (
          <Link key={x.d} href={x.href} aria-current={x.current ? "date" : undefined} aria-label={x.label}
            className={`${x.className}${over === x.d ? " drop" : ""}`}
            onDragOver={(e) => { if (dragged.current && x.d >= today) { e.preventDefault(); setOver(x.d); } }}
            onDragLeave={() => setOver((o) => (o === x.d ? null : o))}
            onDrop={(e) => { e.preventDefault(); drop(x.d); }}>
            <span className="row" style={{ justifyContent: "space-between", gap: 4 }}>
              <span className="d">{Number(x.d.slice(8))}</span>
              {x.count ? <span className="c">{x.count}</span> : null}
            </span>
            <span className="pins">
              {x.items.slice(0, 6).map((it) => {
                const movable = it.status === "scheduled" || it.status === "failed";
                return (
                  <img key={it.id} className={`thumb ${it.status}${movable ? " grab" : ""}`} src={it.src} alt="" title={movable ? `${it.title}: drag to another day` : it.title}
                    draggable={movable} onDragStart={(e) => { dragged.current = it; e.dataTransfer.effectAllowed = "move"; e.dataTransfer.setData("text/plain", it.id); }}
                    onDragEnd={() => { dragged.current = null; setOver(null); }} />
                );
              })}
              {x.items.length > 6 ? <span className="c">+{x.items.length - 6}</span> : null}
            </span>
          </Link>
        ))}
      </div>
    </>
  );
}
