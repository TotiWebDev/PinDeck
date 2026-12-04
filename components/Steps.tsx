import Link from "next/link";
import { Icon } from "@/components/Icon.tsx";

/** The four steps from an article to a scheduled pin. `at` is the current step (1–4); earlier ones show as done. */
export function Steps({ at, hrefs = [] }: { at: 1 | 2 | 3 | 4; hrefs?: (string | undefined)[] }) {
  const names = ["Add an article", "Pick photos and words", "Choose boards and times", "Confirm and schedule"];
  return (
    <ol className="steps" aria-label={`Step ${at} of 4`}>
      {names.map((n, i) => {
        const step = i + 1, done = step < at, href = hrefs[i];
        const inner = <><span className="b">{done ? <Icon name="check" size={16} /> : step}</span><span className="t">{n}</span></>;
        const props = { className: done ? "done" : undefined, "aria-current": step === at ? ("step" as const) : undefined };
        return <li key={n}>{href && step !== at ? <Link href={href} {...props}>{inner}</Link> : <span className={`s ${props.className ?? ""}`} aria-current={props["aria-current"]}>{inner}</span>}</li>;
      })}
    </ol>
  );
}
