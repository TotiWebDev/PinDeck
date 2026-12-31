import Link from "next/link";
import { Submit } from "@/components/Submit.tsx";
import { Flash } from "@/components/Flash.tsx";
import { allRows, db, getSettings, must } from "@/lib/db.ts";
import { boardPlan, type PBoard, type Pick, type PPost } from "@/lib/priorities.ts";
import { addVariation, createPinsForPost } from "@/app/actions.ts";

const SHOWN = 5;

/** Which boards need pins most (against their share of the next 30 days) and the articles to make them from. */
export default async function WhatToPin({ searchParams }: { searchParams: Promise<{ error?: string; ok?: string }> }) {
  const sp = await searchParams;
  const [s, boardsRes, postsRes] = await Promise.all([
    getSettings(),
    db.from("boards").select("id, name, categories, priority").eq("active", true).order("name"),
    allRows((from, to) => db.from("posts").select("id, title, categories, board_ids, peak_months, published_at, pins(id, schedules(board_id, status, publish_at, outbound_clicks))").order("id").range(from, to)),
  ]);
  const boards = must(boardsRes) as PBoard[];
  const plans = boardPlan(boards, must(postsRes) as unknown as PPost[], new Date(), s.board_repeat_days);
  const unmapped = boards.every((b) => !b.categories.length);
  const anyClicks = plans.some((p) => p.clicksPerPin != null);
  const most = Math.max(1, ...plans.map((p) => Math.max(p.upcoming, p.share)));

  const status = (gap: number) => gap > 0 ? <span className="tag failed" style={{ textTransform: "none" }}>Needs about {gap} more</span>
    : gap < 0 ? <span className="tag scheduled" style={{ textTransform: "none" }}>{-gap} ahead</span>
    : <span className="tag published" style={{ textTransform: "none" }}>On track</span>;
  const season = (r: Pick) => !r.season ? null : <span className="chip accent">{r.season.phase === "now" ? `In season · ${r.season.label}` : `Peak ${r.season.label} in ${r.season.days} days`}</span>;
  const action = (r: Pick) => r.drafts
    ? <Link className="btn sm primary" href={`/studio/${r.post.id}?step=schedule`}>Schedule {r.drafts} {r.drafts === 1 ? "draft" : "drafts"}</Link>
    : !r.post.pins.length
      ? <form action={createPinsForPost}><input type="hidden" name="post_id" value={r.post.id} /><Submit className="btn sm" pending="Writing pins…">Make {s.pins_per_post} pins</Submit></form>
      : <form action={addVariation}><input type="hidden" name="post_id" value={r.post.id} /><Submit className="btn sm" pending="Writing…">Write a new pin</Submit></form>;

  return (
    <>
      <div className="head">
        <div>
          <h1>What to pin</h1>
          <p className="sub">Boards furthest below their share of the next 30 days come first. Each lists the articles that fit it and haven’t been pinned there in the last {s.board_repeat_days} days.</p>
        </div>
      </div>
      <Flash sp={sp} />
      {unmapped ? (
        <p className="box small">None of your boards has WordPress categories mapped, so articles are matched by board name (“Sri Lanka”) and the boards Gemini picked for them. <Link href="/boards">Map categories on Boards</Link> for fuller lists.</p>
      ) : null}

      <section className="card scroll" aria-labelledby="balance-h">
        <h2 id="balance-h" className="sr">Board balance</h2>
        <table>
          <thead><tr><th>Board</th><th>Next 30 days</th><th className="num">Published, last 30 days</th>{anyClicks ? <th className="num">Visits per pin</th> : null}<th className="num">Articles that fit</th><th></th></tr></thead>
          <tbody>
            {plans.map((p) => (
              <tr key={p.board.id}>
                <td><a href={`#b-${p.board.id}`}>{p.board.name}</a></td>
                <td style={{ minWidth: 180 }}>
                  <div className="row" style={{ gap: 8, flexWrap: "nowrap" }}>
                    <span className="meter" aria-hidden="true"><span style={{ width: `${(p.upcoming / most) * 100}%` }} /><i style={{ left: `${(p.share / most) * 100}%` }} /></span>
                    <span className="small">{p.upcoming} <span className="muted">/ {Math.round(p.share)}</span></span>
                  </div>
                </td>
                <td className="num">{p.recent}</td>
                {anyClicks ? <td className="num">{p.clicksPerPin == null ? "–" : p.clicksPerPin.toFixed(1)}</td> : null}
                <td className="num">{p.fits}</td>
                <td>{status(p.gap)}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <p className="small muted" style={{ padding: "0 16px 14px" }}>Next 30 days: pins scheduled on the board, against its fair share of everything scheduled (the line). Boards with a higher priority on the Boards page get a bigger share.</p>
      </section>

      {plans.map((p) => (
        <section key={p.board.id} id={`b-${p.board.id}`} className="card pad stack" aria-labelledby={`h-${p.board.id}`} style={{ gap: 10 }}>
          <div className="card-head">
            <h2 id={`h-${p.board.id}`}>{p.board.name}</h2>
            {status(p.gap)}
          </div>
          {p.ready.length ? (
            <div className="list">
              {p.ready.slice(0, SHOWN).map((r) => (
                <div key={r.post.id} className="listrow pickrow">
                  <span className="grow"><Link href={`/studio/${r.post.id}`} style={{ fontWeight: 600 }}>{r.post.title}</Link><br />
                    <span className="small muted">{r.drafts ? `${r.drafts} ${r.drafts === 1 ? "draft" : "drafts"} waiting` : r.post.pins.length ? `${r.post.pins.length} ${r.post.pins.length === 1 ? "pin" : "pins"}, none free` : "No pins yet"}</span></span>
                  {season(r)}
                  {action(r)}
                </div>
              ))}
            </div>
          ) : (
            <p className="small muted">{p.fits === 1 ? `The one article that fits was pinned here in the last ${s.board_repeat_days} days.` : p.fits ? `All ${p.fits} articles that fit were pinned here in the last ${s.board_repeat_days} days.` : "No articles matched this board yet."} {p.fits ? null : <Link href="/boards">Map its categories</Link>}</p>
          )}
          {p.ready.length > SHOWN ? <p className="small muted">{p.ready.length - SHOWN} more articles fit this board.</p> : null}
        </section>
      ))}
    </>
  );
}
