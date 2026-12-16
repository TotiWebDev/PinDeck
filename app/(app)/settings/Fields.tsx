"use client";
import { useState } from "react";

/** Daily times as time pickers; the form still receives "08:00, 12:30" in `name`. */
export function TimeList({ name, initial }: { name: string; initial: string[] }) {
  const [times, setTimes] = useState(initial.length ? initial : ["12:00"]);
  const set = (i: number, v: string) => setTimes((t) => t.map((x, j) => (j === i ? v : x)));
  const clean = [...new Set(times.filter(Boolean))].sort();
  return (
    <fieldset className="listfield">
      <legend>Times of day</legend>
      <input type="hidden" name={name} value={clean.join(", ")} />
      <div className="row" style={{ gap: 8 }}>
        {times.map((t, i) => (
          <span key={i} className="pill-input">
            <input type="time" value={t} onChange={(e) => set(i, e.target.value)} aria-label={`Time ${i + 1}`} required />
            <button type="button" className="btn sm ghost icon" onClick={() => setTimes((x) => x.filter((_, j) => j !== i))} disabled={times.length === 1} aria-label={`Remove ${t || "time"}`}>✕</button>
          </span>
        ))}
        <button type="button" className="btn sm" onClick={() => setTimes((x) => [...x, ""])}>+ Add time</button>
      </div>
      {clean.length < times.filter(Boolean).length ? <span className="small muted">The same time twice is saved once.</span> : null}
    </fieldset>
  );
}

/** Brand colours as swatches with a colour picker; the form still receives "#1f5f63, #b8336a" in `name`. */
export function ColorList({ name, initial, max = 12 }: { name: string; initial: string[]; max?: number }) {
  const [colors, setColors] = useState(initial);
  return (
    <fieldset className="listfield">
      <legend>Colours offered on every pin (up to {max})</legend>
      <input type="hidden" name={name} value={colors.join(", ")} />
      <div className="row" style={{ gap: 8 }}>
        {colors.map((c, i) => (
          <span key={i} className="pill-input">
            <input type="color" value={c} onChange={(e) => setColors((x) => x.map((y, j) => (j === i ? e.target.value : y)))} aria-label={`Colour ${i + 1}`} />
            <code className="small">{c}</code>
            <button type="button" className="btn sm ghost icon" onClick={() => setColors((x) => x.filter((_, j) => j !== i))} aria-label={`Remove ${c}`}>✕</button>
          </span>
        ))}
        {colors.length < max ? <button type="button" className="btn sm" onClick={() => setColors((x) => [...x, "#1f5f63"])}>+ Add colour</button> : null}
      </div>
      {!colors.length ? <span className="small muted">No brand colours: pins offer the standard palette.</span> : null}
    </fieldset>
  );
}
