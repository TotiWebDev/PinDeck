import Link from "next/link";
import { Submit } from "@/components/Submit.tsx";
import { pinImagePath } from "@/lib/pinimage.ts";
import { db, getSettings, must } from "@/lib/db.ts";
import { fmt, localDate } from "@/lib/time.ts";
import { hm } from "@/lib/pinitem.ts";
import { planFill, waitingPins } from "@/lib/pipeline.ts";
import { fillCalendar } from "@/app/actions.ts";

export const maxDuration = 60;
const MAX = 100;

/** Preview of "Fill the calendar": where each waiting pin would go. Nothing is saved until the person confirms. */
export default async function Fill() {
  const s = await getSettings();
  const waiting = await waitingPins();
  const offered = waiting.slice(0, MAX);
  const [placed, boards] = await Promise.all([planFill(offered.map((p) => p.id)), db.from("boards").select("id, name")]);
  const boardName = new Map((must(boards) as { id: string; name: string }[]).map((b) => [b.id, b.name]));
  const pin = new Map(offered.map((p) => [p.id, p]));
  const left = offered.filter((p) => !placed.some((x) => x.pinId === p.id));
  const sorted = [...placed].sort((a, b) => +a.at - +b.at);
  const day = (at: Date) => fmt(at, s.tz, { day: "numeric", month: "short" });
  const byDay = new Map<string, typeof placed>();
  for (const x of sorted) { const d = localDate(x.at, s.tz); byDay.set(d, [...(byDay.get(d) ?? []), x]); }

  return (
    <>
      <div className="head">
        <div>
          <h1>Fill the calendar</h1>
          <p className="sub">Where your waiting pins would go, using your daily times, limits and gaps · nothing is saved until you confirm</p>
        </div>
        <Link className="btn" href="/calendar">Back to calendar</Link>
      </div>

      {!offered.length ? <section className="card pad"><p className="muted">No pins are waiting. <Link href="/create">Create pins</Link> from an article.</p></section> : (
        <form action={fillCalendar} className="stack" style={{ gap: "var(--gap)" }}>
          <section className="card pad stack" style={{ gap: 16 }}>
            <p>
              <strong>{placed.length} of {offered.length}</strong> waiting pins fit{sorted.length ? `, from ${day(sorted[0].at)} to ${day(sorted[sorted.length - 1].at)}` : ""}.
              {waiting.length > MAX ? ` Showing the newest ${MAX} of ${waiting.length}.` : ""} Untick any you want to keep back; the others may then move a little earlier.
            </p>
            {[...byDay].map(([d, xs]) => (
              <div key={d}>
                <p className="label" style={{ marginBottom: 6 }}>{fmt(d + "T12:00:00Z", "UTC", { weekday: "long", day: "numeric", month: "long" })} · {xs.length}</p>
                <div className="list">
                  {xs.map((x) => {
                    const p = pin.get(x.pinId)!;
                    return (
                      <label key={x.pinId} className="listrow fill-row">
                        <input type="checkbox" name="pin_ids" value={x.pinId} defaultChecked aria-label={`Schedule ${p.title}`} />
                        <span className="time">{hm(x.at.toISOString(), s.tz)}</span>
                        <img className="thumb" src={pinImagePath(p)} alt="" />
                        <span className="grow"><strong style={{ fontWeight: 600 }}>{p.title}</strong><br /><span className="small muted">{p.posts.title} · to {boardName.get(x.boardId)}</span></span>
                      </label>
                    );
                  })}
                </div>
              </div>
            ))}
            {left.length ? <p className="small muted">{left.length} {left.length === 1 ? "pin doesn’t" : "pins don’t"} fit in the next year under your limits and gaps (or every board already has their article): {left.slice(0, 5).map((p) => p.title).join(", ")}{left.length > 5 ? "…" : ""}</p> : null}
          </section>
          {placed.length ? (
            <section className="card pad stack" style={{ gap: 10 }}>
              <p className="label">Publishing confirmation</p>
              <label className="check"><input type="checkbox" name="confirm_rights" required /><span>I own, or have permission to publish, these pins and their photos.</span></label>
              <label className="check"><input type="checkbox" name="confirm_link" required /><span>I checked the article links: they work and match these pins.</span></label>
              <div className="row"><Submit className="btn primary" pending="Scheduling…">Schedule ticked pins</Submit><Link className="btn" href="/review">Review one by one instead</Link></div>
            </section>
          ) : null}
        </form>
      )}
    </>
  );
}
