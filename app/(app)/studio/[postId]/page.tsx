import Link from "next/link";
import { Submit } from "@/components/Submit.tsx";
import { pinImagePath } from "@/lib/pinimage.ts";
import { notFound } from "next/navigation";
import { db, getSettings, must, type Board, type Pin, type Post, type Template } from "@/lib/db.ts";
import { fmt, localDate, addDays } from "@/lib/time.ts";
import { Flash } from "@/components/Flash.tsx";
import { addVariation, deletePin, regenerate, savePin, schedule } from "@/app/actions.ts";

type S = { id: string; pin_id: string; publish_at: string; status: string; boards: { name: string } };

export default async function Studio({ params, searchParams }: { params: Promise<{ postId: string }>; searchParams: Promise<{ error?: string; ok?: string }> }) {
  const { postId } = await params;
  const sp = await searchParams;
  const s = await getSettings();
  const { data: post } = await db.from("posts").select("*").eq("id", postId).single<Post>();
  if (!post) notFound();
  const pins = must(await db.from("pins").select("*").eq("post_id", postId).order("created_at")) as Pin[];
  const templates = must(await db.from("templates").select("*").order("created_at")) as Template[];
  const boards = must(await db.from("boards").select("*").eq("active", true).order("name")) as Board[];
  const scheds = pins.length ? must(await db.from("schedules").select("id, pin_id, publish_at, status, boards(name)").in("pin_id", pins.map((p) => p.id)).order("publish_at")) as unknown as S[] : [];
  const live = new Set(scheds.filter((x) => x.status !== "failed").map((x) => x.pin_id));
  const suggested = new Set([...boards.filter((b) => b.categories.some((c) => post.categories.includes(c))).map((b) => b.id), ...post.board_ids.slice(0, s.pins_per_post)]);
  const tomorrow = addDays(localDate(new Date(), s.tz), 1);

  return (
    <>
      <div className="head">
        <div className="stack" style={{ gap: 4 }}>
          <Link href="/posts" className="small">← Posts</Link>
          <h1 style={{ fontSize: 24 }}>{post.title}</h1>
          <a className="small" href={post.url} target="_blank" rel="noreferrer">{post.url}</a>
        </div>
        <form action={addVariation}><input type="hidden" name="post_id" value={post.id} /><Submit pending="Writing…" className="btn">+ Variation</Submit></form>
      </div>
      <Flash sp={sp} />
      {!pins.length ? <p className="muted">No pins yet. Go back to Posts and press “Make pins”.</p> : null}

      <div className="split">
        <div className="stack">
          {pins.map((pin, i) => {
            const mine = scheds.filter((x) => x.pin_id === pin.id);
            return (
              <section key={pin.id} className="card pad" aria-label={`Pin ${i + 1}`} style={{ display: "grid", gridTemplateColumns: "minmax(160px,240px) minmax(0,1fr)", gap: 24 }}>
                <div className="stack" style={{ gap: 8 }}>
                  <img src={pinImagePath(pin)} alt={pin.alt_text} style={{ width: "100%", aspectRatio: "2/3", borderRadius: 8, background: "var(--raised)" }} />
                  {mine.map((x) => <span key={x.id} className="small"><span className={`tag ${x.status}`}>{x.status}</span> {fmt(x.publish_at, s.tz)} · {x.boards.name}</span>)}
                </div>
                <form action={savePin} className="stack" style={{ gap: 12 }}>
                  <input type="hidden" name="pin_id" value={pin.id} /><input type="hidden" name="post_id" value={post.id} />
                  <h2 style={{ fontSize: 16 }}>Pin {i + 1}</h2>
                  <div className="row" style={{ alignItems: "flex-end" }}>
                    <label className="field grow">Template
                      <select name="template_id" defaultValue={pin.template_id ?? ""}>
                        <option value="">Built-in layout</option>
                        {templates.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
                      </select>
                    </label>
                    <label className="field grow">Photo URL (empty = post’s featured image)
                      <input name="image_url" type="url" defaultValue={pin.image_url ?? ""} placeholder={post.image_url ?? ""} />
                    </label>
                  </div>
                  <label className="field">On-image headline (aim for 40 characters)<input name="headline" maxLength={80} defaultValue={pin.headline} /></label>
                  <label className="field">On-image subline<input name="subline" maxLength={100} defaultValue={pin.subline} /></label>
                  <label className="field">Pin title (max 100)<input name="title" maxLength={100} defaultValue={pin.title} /></label>
                  <label className="field">Description (max 500)<textarea name="description" rows={4} maxLength={500} defaultValue={pin.description} /></label>
                  <label className="field">Alt text<input name="alt_text" maxLength={500} defaultValue={pin.alt_text} /></label>
                  <div className="row">
                    <Submit className="btn primary">Save and re-render</Submit>
                    <Submit pending="Rewriting…" className="btn" formAction={regenerate}>Rewrite with Gemini</Submit>
                    {!live.has(pin.id) ? <Submit className="btn ghost" formAction={deletePin}>Delete</Submit> : null}
                  </div>
                </form>
              </section>
            );
          })}
        </div>

        <form action={schedule} className="card pad stack" style={{ position: "sticky", top: 16 }}>
          <input type="hidden" name="post_id" value={post.id} />
          <h2 style={{ fontSize: 16 }}>Schedule</h2>
          <fieldset className="stack" style={{ gap: 6, border: 0, padding: 0, margin: 0 }}>
            <legend className="small muted" style={{ marginBottom: 6 }}>Pins</legend>
            {pins.map((p, i) => (
              <label key={p.id} className="row" style={{ flexWrap: "nowrap" }}>
                <input type="checkbox" name="pin_ids" value={p.id} defaultChecked={!live.has(p.id)} disabled={live.has(p.id)} />
                <span className="ellipsis">Pin {i + 1}: {p.headline}{live.has(p.id) ? " (scheduled)" : ""}</span>
              </label>
            ))}
          </fieldset>
          <fieldset className="stack" style={{ gap: 6, border: 0, padding: 0, margin: 0 }}>
            <legend className="small muted" style={{ marginBottom: 6 }}>Boards (none ticked = choose automatically)</legend>
            <div className="stack" style={{ gap: 6, maxHeight: 220, overflowY: "auto" }}>
              {boards.map((b) => (
                <label key={b.id} className="row" style={{ flexWrap: "nowrap" }}>
                  <input type="checkbox" name="board_ids" value={b.id} defaultChecked={suggested.has(b.id)} />{b.name}
                </label>
              ))}
            </div>
          </fieldset>
          <fieldset className="stack" style={{ gap: 6, border: 0, padding: 0, margin: 0 }}>
            <legend className="small muted" style={{ marginBottom: 6 }}>When</legend>
            <label className="row"><input type="radio" name="mode" value="auto" defaultChecked />Spread over open slots ({s.min_gap_days} days apart)</label>
            <label className="row"><input type="radio" name="mode" value="at" />First pin at this time, the rest spread after:</label>
            <div className="row" style={{ paddingLeft: 24 }}>
              <input type="date" name="date" aria-label="Date" defaultValue={tomorrow} />
              <input type="time" name="time" aria-label="Time" defaultValue={s.slots[0] ?? "08:00"} />
            </div>
            <label className="row"><input type="radio" name="mode" value="now" />Publish the first pin now</label>
          </fieldset>
          <Submit pending="Scheduling…" className="btn primary" disabled={!pins.length}>Schedule</Submit>
          <span className="small muted">Times in {s.tz}. Max {s.daily_cap} pins a day across the account.</span>
        </form>
      </div>
    </>
  );
}
