import Link from "next/link";
import { notFound } from "next/navigation";
import { Submit } from "@/components/Submit.tsx";
import { Flash } from "@/components/Flash.tsx";
import { Steps } from "@/components/Steps.tsx";
import { Icon } from "@/components/Icon.tsx";
import { pinImagePath } from "@/lib/pinimage.ts";
import { db, getSettings, must, type Board, type Pin, type Post, type Template } from "@/lib/db.ts";
import { fmt, localDate, addDays } from "@/lib/time.ts";
import { addVariation, createPinsForPost, schedule } from "@/app/actions.ts";
import { PinBuilder } from "./PinBuilder.tsx";
import { FALLBACK, photoList } from "@/components/PinLayout.tsx";
import { ScheduleForm } from "./ScheduleForm.tsx";

type S = { id: string; pin_id: string; publish_at: string; status: string; boards: { name: string } };
type Sp = { pin?: string; step?: string; error?: string; ok?: string };

// "Rewrite all" asks Gemini once per pin
export const maxDuration = 120;

export default async function Studio({ params, searchParams }: { params: Promise<{ postId: string }>; searchParams: Promise<Sp> }) {
  const { postId } = await params;
  const sp = await searchParams;
  if (!/^[0-9a-f-]{36}$/i.test(postId)) notFound(); // the queries below would fail on a malformed id instead of finding nothing
  // One round of queries in parallel (each sequential await is a trip to the database); the photo picker's lists come along
  const [s, { data: post }, pins, templates, boards, scheds, others, used] = await Promise.all([
    getSettings(),
    db.from("posts").select("*").eq("id", postId).maybeSingle<Post>(),
    db.from("pins").select("*").eq("post_id", postId).order("created_at").then((r) => must(r) as Pin[]),
    db.from("templates").select("*").order("created_at").then((r) => must(r) as Template[]),
    db.from("boards").select("*").eq("active", true).order("name").then((r) => must(r) as Board[]),
    db.from("schedules").select("id, pin_id, publish_at, status, boards(name), pins!inner(post_id)").eq("pins.post_id", postId).order("publish_at").then((r) => must(r) as unknown as S[]),
    // Photos from the other articles (newest first) and every photo already on a pin, for the photo picker
    db.from("posts").select("id, title, images, image_url").neq("id", postId).order("published_at", { ascending: false }).limit(200)
      .then((r) => (must(r) as Pick<Post, "id" | "title" | "images" | "image_url">[]).map((p) => ({ id: p.id, title: p.title, photos: [...new Set([p.image_url, ...(p.images ?? [])].filter((x): x is string => !!x))] })).filter((p) => p.photos.length)),
    db.from("pins").select("id, image_url, boxes")
      .then((r) => (must(r) as Pick<Pin, "id" | "image_url" | "boxes">[]).flatMap((p) => [p.image_url, ...(p.boxes ?? []).map((b) => b.src)].filter((x): x is string => !!x).map((u): [string, string] => [u, p.id]))),
  ]);
  if (!post) notFound();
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
          pins={pins.map((p) => ({ id: p.id, headline: p.headline, src: pinImagePath(p), live: live.has(p.id),
            when: scheds.filter((x) => x.pin_id === p.id && x.status !== "failed").map((x) => `${x.status === "published" ? "Published" : "Scheduled"} ${fmt(x.publish_at, s.tz)} · ${x.boards.name}`) }))}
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

  // A pin that is queued again shows its next time, not the old published one
  const status = (p: Pin) => scheds.filter((x) => x.pin_id === p.id && x.status !== "failed").sort((a, b) => Number(a.status === "published") - Number(b.status === "published")).map((x) => `${x.status === "published" ? "Published" : "Scheduled"} ${fmt(x.publish_at, s.tz)}`)[0] ?? "Draft";

  const layout = (p: Pin) => {
    const tpl = templates.find((t) => t.id === p.template_id);
    return p.boxes?.length ? p.boxes : tpl?.boxes?.length ? tpl.boxes : FALLBACK;
  };

  return (
    <>
      <Flash sp={sp} />
      <PinBuilder
        key={`${post.id}-${pin.id}`} host={host} start={pin.id}
        post={{ id: post.id, title: post.title, url: post.url }}
        each={pins.map((p) => ({
          pin: { id: p.id, title: p.title, description: p.description, alt_text: p.alt_text }, stamp: p.updated_at,
          editable: !live.has(p.id), styleId: p.template_id ?? "", boxes: layout(p), photos: photoList(p, post), headline: p.headline, subline: p.subline, tagline: p.tagline ?? "",
        }))}
        pins={pins.map((p) => ({ id: p.id, src: pinImagePath(p), status: status(p), href: `${base}?pin=${p.id}` }))}
        scheduleHref={`${base}?step=schedule`} drafts={pins.filter((p) => !live.has(p.id)).length}
        styles={templates.map((t) => ({ id: t.id, name: t.name, boxes: t.boxes, background_url: t.background_url, font_url: t.font_url }))}
        others={others} used={used} brand={s.brand_colors ?? []}
      />
    </>
  );
}
