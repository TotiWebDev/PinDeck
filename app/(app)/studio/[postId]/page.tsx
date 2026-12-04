import Link from "next/link";
import { notFound } from "next/navigation";
import { Submit } from "@/components/Submit.tsx";
import { Flash } from "@/components/Flash.tsx";
import { Steps } from "@/components/Steps.tsx";
import { Icon } from "@/components/Icon.tsx";
import { pinImagePath } from "@/lib/pinimage.ts";
import { db, getSettings, must, type Board, type Pin, type Post, type Template } from "@/lib/db.ts";
import { fmt, localDate, addDays } from "@/lib/time.ts";
import { addVariation, createPinsForPost, deletePin, regenerate, savePin, schedule } from "@/app/actions.ts";
import { PinBuilder } from "./PinBuilder.tsx";
import { FALLBACK, photoList } from "@/components/PinLayout.tsx";
import { ScheduleForm } from "./ScheduleForm.tsx";

type S = { id: string; pin_id: string; publish_at: string; status: string; boards: { name: string } };
type Sp = { pin?: string; step?: string; error?: string; ok?: string };

export default async function Studio({ params, searchParams }: { params: Promise<{ postId: string }>; searchParams: Promise<Sp> }) {
  const { postId } = await params;
  const sp = await searchParams;
  const s = await getSettings();
  const { data: post } = await db.from("posts").select("*").eq("id", postId).single<Post>();
  if (!post) notFound();
  const [pins, templates, boards] = await Promise.all([
    db.from("pins").select("*").eq("post_id", postId).order("created_at").then((r) => must(r) as Pin[]),
    db.from("templates").select("*").order("created_at").then((r) => must(r) as Template[]),
    db.from("boards").select("*").eq("active", true).order("name").then((r) => must(r) as Board[]),
  ]);
  const scheds = pins.length ? must(await db.from("schedules").select("id, pin_id, publish_at, status, boards(name)").in("pin_id", pins.map((p) => p.id)).order("publish_at")) as unknown as S[] : [];
  const live = new Set(scheds.filter((x) => x.status !== "failed").map((x) => x.pin_id));
  const suggested = new Set([...boards.filter((b) => b.categories.some((c) => post.categories.includes(c))).map((b) => b.id), ...post.board_ids.slice(0, s.pins_per_post)]);
  const base = `/studio/${post.id}`;
  const pin = pins.find((p) => p.id === sp.pin) ?? pins.find((p) => !live.has(p.id)) ?? pins[0];
  const host = new URL(post.url).hostname.replace(/^www\./, "");

  const header = (
    <div className="head">
      <div style={{ minWidth: 0, flex: "1 1 420px" }}>
        <Link href="/posts" className="back"><Icon name="left" size={16} />Posts and pins</Link>
        <h1>{post.title}</h1>
        <p className="sub row" style={{ gap: 8 }}>
          <a className="chip line" href={post.url} target="_blank" rel="noreferrer"><Icon name="external" size={14} />{host}</a>
          <span>{pins.length} {pins.length === 1 ? "pin" : "pins"} · {live.size} scheduled · {(post.images ?? []).length} photos found on the page</span>
        </p>
      </div>
      {pins.length ? <form action={addVariation}><input type="hidden" name="post_id" value={post.id} /><Submit pending="Writing…" className="btn"><Icon name="plus" />Another pin</Submit></form> : null}
    </div>
  );

  if (!pins.length) {
    return (
      <>
        {header}
        <Steps at={2} hrefs={["/create"]} />
        <Flash sp={sp} />
        <div className="card empty">
          <Icon name="spark" size={28} />
          <strong>No pins for this article yet</strong>
          <span>Gemini writes {s.pins_per_post} pins from the article’s own words. You then pick each pin’s photo.</span>
          <form action={createPinsForPost}><input type="hidden" name="post_id" value={post.id} /><Submit pending="Writing pins with Gemini…" className="btn primary">Make {s.pins_per_post} pins</Submit></form>
        </div>
      </>
    );
  }

  if (sp.step === "schedule") {
    return (
      <>
        {header}
        <Flash sp={sp} />
        <ScheduleForm
          action={schedule} postId={post.id} postUrl={post.url} editHref={base}
          pins={pins.map((p) => ({ id: p.id, headline: p.headline, src: pinImagePath(p), live: live.has(p.id) }))}
          boards={boards.map((b) => ({ id: b.id, name: b.name, suggested: suggested.has(b.id) })).sort((a, b) => Number(b.suggested) - Number(a.suggested))}
          tz={s.tz} slot={s.slots[0] ?? "08:00"} tomorrow={addDays(localDate(new Date(), s.tz), 1)} gap={s.min_gap_days} cap={s.daily_cap}
        />
        {scheds.length ? (
          <section className="card pad">
            <h2 style={{ marginBottom: 8 }}>Already in the schedule</h2>
            <div className="list">
              {scheds.map((x) => {
                const p = pins.find((q) => q.id === x.pin_id)!;
                return (
                  <div key={x.id} className="listrow">
                    <img className="thumb" src={pinImagePath(p)} alt="" />
                    <span className="grow"><strong>{p.headline}</strong><br /><span className="small muted">{fmt(x.publish_at, s.tz)} · {x.boards.name}</span></span>
                    <span className={`tag ${x.status}`}>{x.status}</span>
                  </div>
                );
              })}
            </div>
          </section>
        ) : null}
      </>
    );
  }

  const formId = `pin-${pin.id}`;
  const mine = scheds.filter((x) => x.pin_id === pin.id);
  const editable = !live.has(pin.id);
  const tpl = templates.find((t) => t.id === pin.template_id);

  return (
    <>
      {header}
      <Steps at={2} hrefs={["/create", undefined, `${base}?step=schedule`]} />
      <Flash sp={sp} />

      <nav className="tabs" aria-label="Pins of this article" style={{ flexWrap: "wrap", borderRadius: "var(--radius-box)", alignSelf: "flex-start" }}>
        {pins.map((p, i) => (
          <Link key={p.id} href={`${base}?pin=${p.id}`} aria-current={p.id === pin.id ? "page" : undefined}>
            Pin {i + 1}{live.has(p.id) ? <Icon name="check" size={14} /> : null}
          </Link>
        ))}
      </nav>

      <PinBuilder
        key={pin.id + pin.updated_at} formId={formId} editable={editable} host={host}
        styles={templates.map((t) => ({ id: t.id, name: t.name, boxes: t.boxes, background_url: t.background_url }))}
        styleId={pin.template_id ?? ""} boxes={pin.boxes?.length ? pin.boxes : tpl?.boxes?.length ? tpl.boxes : FALLBACK}
        photos={photoList(pin, post)} headline={pin.headline} subline={pin.subline}
      />

      <div style={{ display: "grid", gridTemplateColumns: "minmax(0,1fr) minmax(220px,280px)", gap: "var(--gap)", alignItems: "start" }} className="editor">
        <form id={formId} action={savePin} className="card pad stack" style={{ gap: 22 }}>
          <input type="hidden" name="pin_id" value={pin.id} /><input type="hidden" name="post_id" value={post.id} />
          <label className="field"><span>Pin title <span className="hint">up to 100 characters, main keyword first</span></span><input name="title" maxLength={100} defaultValue={pin.title} /></label>
          <label className="field"><span>Description <span className="hint">up to 500 characters</span></span><textarea name="description" rows={4} maxLength={500} defaultValue={pin.description} /></label>
          <label className="field"><span>Alt text <span className="hint">describes the photo</span></span><input name="alt_text" maxLength={500} defaultValue={pin.alt_text} /></label>
          <div className="row">
            <Submit className="btn dark" disabled={!editable}>Save pin</Submit>
            <Submit pending="Rewriting…" className="btn" formAction={regenerate} disabled={!editable}><Icon name="spark" size={18} />Rewrite with Gemini</Submit>
            {editable ? <Submit className="btn danger" formAction={deletePin}>Delete</Submit> : <span className="small muted">Scheduled pins are locked. Remove them from the calendar to edit.</span>}
          </div>
        </form>

        <aside className="stack">
          <div className="card" style={{ padding: 14 }}>
            <img className="pinimg" src={pinImagePath(pin)} alt={pin.alt_text} />
            <p className="small muted" style={{ marginTop: 8, textAlign: "center" }}>The saved pin, as Pinterest gets it</p>
          </div>
          {mine.map((x) => <p key={x.id} className="small row" style={{ gap: 8 }}><span className={`tag ${x.status}`}>{x.status}</span>{fmt(x.publish_at, s.tz)} · {x.boards.name}</p>)}
          <Link className="btn primary wide" href={`${base}?step=schedule`}>Next: boards and times<Icon name="right" size={18} /></Link>
          <p className="small muted" style={{ textAlign: "center" }}>Save each pin you change first.</p>
        </aside>
      </div>
    </>
  );
}
