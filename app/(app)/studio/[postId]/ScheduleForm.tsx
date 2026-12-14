"use client";
import { useState } from "react";
import { Steps } from "@/components/Steps.tsx";
import { Submit } from "@/components/Submit.tsx";

type P = { id: string; headline: string; src: string; live: boolean; when: string[] };
type B = { id: string; name: string; suggested: boolean };

/** Steps 3 and 4: choose pins, boards and time, then confirm. One form, so nothing is lost going back and forth. */
export function ScheduleForm({ action, postId, postUrl, pins, boards, tz, slot, tomorrow, gap, cap, editHref }: {
  action: (f: FormData) => Promise<void>; postId: string; postUrl: string; pins: P[]; boards: B[];
  tz: string; slot: string; tomorrow: string; gap: number; cap: number; editHref: string;
}) {
  const [step, setStep] = useState<3 | 4>(3);
  const [picked, setPicked] = useState(() => new Set(pins.filter((p) => !p.live).map((p) => p.id)));
  const [chosen, setChosen] = useState(() => new Set(boards.filter((b) => b.suggested).map((b) => b.id)));
  const [mode, setMode] = useState("auto");
  const [when, setWhen] = useState({ date: tomorrow, time: slot });
  const toggle = (set: Set<string>, id: string, on: boolean) => { const n = new Set(set); if (on) n.add(id); else n.delete(id); return n; };
  const boardNames = boards.filter((b) => chosen.has(b.id)).map((b) => b.name);

  return (
    <form action={action} className="stack" style={{ gap: "var(--gap)" }}>
      <Steps at={step} hrefs={["/create", editHref]} />
      <input type="hidden" name="post_id" value={postId} />

      <div hidden={step !== 3} className="split">
        <div className="stack" style={{ gap: "var(--gap)" }}>
          <fieldset className="card pad">
            <legend className="sr">Pins to schedule</legend>
            <div className="card-head" style={{ marginBottom: 16 }}><h2>Which pins?</h2><span className="chip">{picked.size} of {pins.length} ticked</span></div>
            {/* Pins not scheduled yet first (newest on top); scheduled and published ones folded away */}
            {(() => {
              const kind = (p: P) => !p.when.length ? "new" : p.when.some((w) => w.startsWith("Scheduled")) ? "Scheduled" : "Published";
              const card = (p: P) => { const i = pins.indexOf(p); return (
                <div key={p.id} className="stack" style={{ gap: 6 }}>
                <label className="check" style={{ flexDirection: "column", gap: 8, opacity: p.live ? 0.55 : 1 }}>
                  <img className="pinimg" src={p.src} alt="" style={{ outline: picked.has(p.id) ? "3px solid var(--accent)" : "none", outlineOffset: 2 }} />
                  <span className="row" style={{ flexWrap: "nowrap", alignItems: "flex-start" }}>
                    <input type="checkbox" name="pin_ids" value={p.id} checked={picked.has(p.id)} onChange={(e) => setPicked(toggle(picked, p.id, e.target.checked))} />
                    <span className="small"><strong>Pin {i + 1}</strong><br /><span className="muted">{p.headline}</span></span>
                  </span>
                </label>
                <span className="small muted">{p.when.length ? p.when.map((w) => <span key={w}>{w}<br /></span>) : "Not scheduled yet"}</span>
                {/* Only this pin, at a time the person picks: their time overrides gaps, caps and board repeats */}
                <button type="button" className="btn sm" onClick={() => { setPicked(new Set([p.id])); setMode("at"); document.getElementById("when")?.scrollIntoView({ behavior: "smooth" }); }}>Pick a time for this pin</button>
                </div>); };
              const of = (k: string) => pins.filter((p) => kind(p) === k);
              return <>
                <div className="pinrow">{of("new").reverse().map(card)}</div>
                {["Scheduled", "Published"].map((k) => of(k).length ? (
                  <details key={k} className="group" style={{ marginTop: 16 }}>
                    <summary>{k} ({of(k).length})</summary>
                    <div className="pinrow" style={{ marginTop: 8 }}>{of(k).map(card)}</div>
                  </details>
                ) : null)}
              </>;
            })()}
          </fieldset>
          <fieldset className="card pad">
            <legend className="sr">Boards</legend>
            <div className="card-head" style={{ marginBottom: 6 }}><h2>Which boards?</h2></div>
            <p className="small muted" style={{ marginBottom: 14 }}>Boards without this article go first; a board gets it again only after your repeat gap in Settings. Tick none and Boardcast Studio picks the best fits.</p>
            <div className="grid2" style={{ gap: 8, gridTemplateColumns: "repeat(auto-fill,minmax(250px,1fr))" }}>
              {boards.map((b) => (
                <label key={b.id} className="box check" style={{ padding: "12px 14px", alignItems: "center", background: chosen.has(b.id) ? "var(--accent-soft)" : undefined }}>
                  <input type="checkbox" name="board_ids" value={b.id} checked={chosen.has(b.id)} onChange={(e) => setChosen(toggle(chosen, b.id, e.target.checked))} />
                  <span className="grow" style={{ fontWeight: 600 }}>{b.name}</span>
                  {b.suggested ? <span className="chip ok" style={{ height: 24, fontSize: 11 }}>Suggested</span> : null}
                </label>
              ))}
              {!boards.length ? <p className="small muted">No boards yet: connect Pinterest in Settings and sync your boards.</p> : null}
            </div>
          </fieldset>
        </div>
        <fieldset id="when" className="card pad stack sticky" style={{ gap: 14 }}>
          <legend className="sr">When</legend>
          <h2>When?</h2>
          {[
            ["auto", "Spread over my open times", `One pin per time slot, ${gap} days apart, at most ${cap} a day.`],
            ["at", "Start at a set time", "The first pin goes out exactly then on a board you tick, even past your gaps and limits. The rest spread after it."],
            ["now", "Publish the first pin now", "The rest are spread after it."],
          ].map(([v, t, n]) => (
            <label key={v} className="box check" style={{ background: mode === v ? "var(--accent-soft)" : undefined }}>
              <input type="radio" name="mode" value={v} checked={mode === v} onChange={() => setMode(v)} />
              <span><strong>{t}</strong><br /><span className="small muted">{n}</span></span>
            </label>
          ))}
          <div className="row" hidden={mode !== "at"} style={{ flexWrap: "nowrap" }}>
            <input type="date" name="date" aria-label="Date" value={when.date} onChange={(e) => setWhen({ ...when, date: e.target.value })} style={{ flex: 1, minWidth: 0 }} />
            <input type="time" name="time" aria-label="Time" value={when.time} onChange={(e) => setWhen({ ...when, time: e.target.value })} />
          </div>
          <p className="small muted">Times in {tz}.</p>
          <button type="button" className="btn primary" disabled={!picked.size} onClick={() => { setStep(4); window.scrollTo({ top: 0 }); }}>Next: confirm</button>
        </fieldset>
      </div>

      <div hidden={step !== 4} className="split">
        <section className="card pad stack">
          <h2>Ready to schedule {picked.size} {picked.size === 1 ? "pin" : "pins"}</h2>
          <div className="pinrow" style={{ gridTemplateColumns: "repeat(auto-fill,minmax(110px,1fr))" }}>
            {pins.filter((p) => picked.has(p.id)).map((p) => <img key={p.id} className="pinimg" src={p.src} alt={p.headline} />)}
          </div>
          <dl className="grid2" style={{ margin: 0 }}>
            <div className="box"><dt className="label">Boards</dt><dd style={{ margin: "6px 0 0", fontWeight: 600 }}>{boardNames.length ? boardNames.join(", ") : "Chosen for you, one per pin"}</dd></div>
            <div className="box"><dt className="label">When</dt><dd style={{ margin: "6px 0 0", fontWeight: 600 }}>{mode === "now" ? "First pin now, the rest spread after" : mode === "at" ? `From ${when.date} at ${when.time}` : "Spread over your open times"}</dd></div>
            <div className="box"><dt className="label">Each pin links to</dt><dd style={{ margin: "6px 0 0", fontWeight: 600, overflowWrap: "anywhere" }}><a href={postUrl} target="_blank" rel="noreferrer">{postUrl.replace(/^https?:\/\//, "")}</a><br /><span className="small muted" style={{ fontWeight: 400 }}>with Pinterest tracking tags (utm_source=pinterest) for Analytics</span></dd></div>
          </dl>
        </section>
        <div className="stack sticky">
          <fieldset className="confirm">
            <legend className="sr">Publishing confirmation</legend>
            <div><p className="label">Publishing confirmation</p><p className="small" style={{ marginTop: 4 }}>Check these before the pins go into the schedule.</p></div>
            <label className="check"><input type="checkbox" name="confirm_rights" required /><span>I own, or have permission to publish, this content and its photos.</span></label>
            <label className="check"><input type="checkbox" name="confirm_link" required /><span>I opened the article link: it works and matches these pins.</span></label>
          </fieldset>
          <Submit className="btn primary wide" pending="Scheduling…">Add to schedule</Submit>
          <button type="button" className="btn wide" onClick={() => setStep(3)}>Back</button>
        </div>
      </div>
    </form>
  );
}
