"use client";
import { useEffect, useState } from "react";

/** Questions on the left, the chosen answer large on the right (inline under the question on a phone). */
export function Faq({ items }: { items: { q: string; a: string }[] }) {
  const [sel, setSel] = useState(0);
  const [js, setJs] = useState(false);
  useEffect(() => setJs(true), []);
  return (
    <section id="questions" className={`tile faq${js ? "" : " nojs"}`} aria-labelledby="questions-h" data-reveal>
      <h2 id="questions-h">Questions</h2>
      <ul>
        {items.map((it, i) => (
          <li key={it.q}>
            <button aria-expanded={sel === i} aria-controls="answer" onClick={() => setSel(i)} onMouseEnter={() => setSel(i)} onFocus={() => setSel(i)}>{it.q}</button>
            <p className="inline" hidden={js && sel !== i}>{it.a}</p>
          </li>
        ))}
      </ul>
      <div className="pane" id="answer" aria-live="polite"><p key={sel}>{items[sel].a}</p></div>
    </section>
  );
}
