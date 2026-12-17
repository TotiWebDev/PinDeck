import { Submit } from "@/components/Submit.tsx";
import { setSeason } from "@/app/actions.ts";
import { MONTH_SHORT, guessMonths, monthsLabel } from "@/lib/season.ts";

/** The post's peak months as a chip; opening it lets you tick months, go back to the guess, or mark it not seasonal. */
export function SeasonEdit({ post, back }: { post: { id: string; title: string; categories?: string[]; peak_months?: number[] | null }; back: string }) {
  const auto = post.peak_months == null;
  const months = post.peak_months ?? guessMonths(post.title, post.categories);
  return (
    <details className="season">
      <summary className={`chip line${months.length ? "" : " unset"}`} title={auto ? "Guessed from the title; open to change" : "Set by you; open to change"}>
        {months.length ? `Peak ${monthsLabel(months)}` : auto ? "Set season" : "Not seasonal"}
      </summary>
      <form action={setSeason} className="season-pop">
        <input type="hidden" name="post_id" value={post.id} />
        <input type="hidden" name="back" value={back} />
        <fieldset>
          <legend className="small muted">When do people search for this? {auto ? "Guessed from the title." : ""}</legend>
          <div className="months">
            {MONTH_SHORT.map((m, i) => (
              <label key={m} className="month"><input type="checkbox" name="month" value={i + 1} defaultChecked={months.includes(i + 1)} />{m}</label>
            ))}
          </div>
        </fieldset>
        <div className="row" style={{ gap: 6 }}>
          <Submit name="mode" value="months" className="btn sm primary" pending="Saving…">Save months</Submit>
          {!auto ? <Submit name="mode" value="auto" className="btn sm ghost">Guess again</Submit> : null}
          <Submit name="mode" value="none" className="btn sm ghost">Not seasonal</Submit>
        </div>
      </form>
    </details>
  );
}
