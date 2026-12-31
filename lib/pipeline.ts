import { allRows, db, getSettings, must, type Board, type Pin, type Post, type Schedule, type Template } from "./db.ts";
import { plan, type Busy, type Placement } from "./distribute.ts";
import { writeCopy } from "./gemini.ts";
import { createPin, pinStats } from "./pinterest.ts";
import { addDays, fmt } from "./time.ts";
import { groupBy, halfHour } from "./results.ts";
import { pinImageUrl, pinLink } from "./pinimage.ts";
import { nextAttempt } from "./retry.ts";
import { checkLink } from "./linkcheck.ts";
import { failureEmail, sendAlert } from "./alert.ts";
import { syncPosts } from "./wordpress.ts";
import { fetchPage } from "./extract.ts";
import { BUILT_IN } from "./styles.ts";

const activeBoards = async () => must(await db.from("boards").select("*").eq("active", true)) as Board[];

/** Gemini writes copy for `count` variations; each gets the next active style and its own photo from the article. */
export async function makePins(postId: string, count?: number, onlyIfNone = false): Promise<Pin[]> {
  if (!onlyIfNone) return draftPins(postId, count);
  // Autopilot: only the run that flips autopilot_at from empty drafts this post (Sync button + cron at the same time)
  const claimed = must(await db.from("posts").update({ autopilot_at: new Date().toISOString() }).eq("id", postId).is("autopilot_at", null).select("id"));
  if (!claimed.length) return [];
  try { return await draftPins(postId, count, true); }
  catch (e) { await db.from("posts").update({ autopilot_at: null }).eq("id", postId); throw e; } // the next sync tries again
}

/**
 * WordPress sync stores only titles and links: the article's text, headings and photos are read the first time
 * Gemini writes for it (and once more for articles read before headings were kept).
 */
async function readArticle(post: Post): Promise<Post> {
  if (post.content_text && (post.images ?? []).length >= 2 && post.headings) return post;
  try {
    const page = await fetchPage(post.url);
    return must(await db.from("posts").update({
      images: page.images.length > (post.images ?? []).length ? page.images : post.images,
      image_url: post.image_url ?? page.image_url,
      content_text: post.content_text || page.content_text,
      excerpt: post.excerpt || page.excerpt,
      headings: page.headings,
    }).eq("id", post.id).select("*").single()) as Post;
  } catch { return post; } // the article stays as it is; Gemini works from what is stored
}

async function draftPins(postId: string, count?: number, onlyIfNone = false): Promise<Pin[]> {
  const s = await getSettings();
  const post = await readArticle(must(await db.from("posts").select("*").eq("id", postId).single()) as Post);
  const boards = await activeBoards();
  const templates = await activeTemplates();
  const photos = [...new Set([post.image_url, ...(post.images ?? [])].filter((x): x is string => !!x))];
  const n = count ?? s.pins_per_post;
  const copy = await writeCopy(post, boards, n, s.voice);
  // Counted after Gemini, right before the insert: "Another pin" continues the rotation, and pins someone made
  // by hand in the meantime make autopilot stop here
  const existing = must(await db.from("pins").select("id").eq("post_id", postId)).length;
  if (onlyIfNone && existing) return [];
  must(await db.from("posts").update({ board_ids: copy.board_ids }).eq("id", postId));
  return must(await db.from("pins").insert(copy.pins.map((c, i) => ({
    post_id: postId, ...c,
    template_id: templates.length ? templates[(existing + i) % templates.length].id : null,
    image_url: photos.length ? photos[(existing + i) % photos.length] : null,
  }))).select("*")) as Pin[];
}

/** Active styles; the built-in ones are added the first time none exist, so new pins never fall back to the plain layout. */
async function activeTemplates(): Promise<Template[]> {
  const all = must(await db.from("templates").select("*").order("created_at")) as Template[];
  if (!all.length) return must(await db.from("templates").insert(BUILT_IN.map((t) => ({ ...t, active: true }))).select("*")) as Template[];
  return all.filter((t) => t.active);
}

/** Adds article pages as posts, three fetches at a time; a URL already known is refreshed, not duplicated. */
export async function importUrls(urls: string[]) {
  const ids: string[] = [], errors: string[] = [];
  for (let i = 0; i < urls.length; i += 3) {
    await Promise.all(urls.slice(i, i + 3).map(async (u, j) => {
      try {
        const page = await fetchPage(u);
        const known = must(await db.from("posts").select("id").eq("url", page.url).limit(1))[0];
        ids[i + j] = known
          ? (must(await db.from("posts").update({ images: page.images, image_url: page.image_url, headings: page.headings }).eq("id", known.id)), known.id)
          : must(await db.from("posts").insert({ ...page, published_at: new Date().toISOString() }).select("id").single()).id;
      } catch (e) { errors.push(`${u}: ${e instanceof Error ? e.message : e}`); }
    }));
  }
  return { ids: ids.filter(Boolean), errors };
}

/** Fresh words for one pin from Gemini: headline, subline, tagline, title, description, alt text. */
async function freshCopy(pinId: string, hint = "") {
  const s = await getSettings();
  const pin = must(await db.from("pins").select("*, posts(*)").eq("id", pinId).single());
  const copy = await writeCopy(await readArticle(pin.posts as Post), await activeBoards(), 1, s.voice, hint);
  if (!copy.pins[0]) throw new Error("Gemini returned no copy. Try again.");
  return { pin: pin as Pin, words: copy.pins[0] };
}

/** Rewrites the copy of one pin in place (Studio "Rewrite"), optionally steered by the author's `hint`. */
export async function regeneratePin(pinId: string, hint = "") {
  const { words } = await freshCopy(pinId, hint);
  must(await db.from("pins").update({ ...words, updated_at: new Date().toISOString() }).eq("id", pinId));
}

/** A new draft with the pin's photo, style and layout but freshly written words (Studio "Duplicate"). Returns its id. */
export async function duplicatePin(pinId: string): Promise<string> {
  const { pin, words } = await freshCopy(pinId);
  return must(await db.from("pins").insert({
    post_id: pin.post_id, template_id: pin.template_id, image_url: pin.image_url, boxes: pin.boxes, ...words,
  }).select("id").single()).id;
}

/** Board order for a post: chosen boards, else boards mapped to its categories, else Gemini's picks, then the rest by priority. */
function rankBoards(post: Post, boards: Board[], chosen?: string[]): Board[] {
  if (chosen?.length) return chosen.map((id) => boards.find((b) => b.id === id)).filter((b): b is Board => !!b);
  const score = (b: Board) =>
    (b.categories.some((c) => post.categories.includes(c)) ? 100 : 0) +
    (post.board_ids.includes(b.id) ? 50 - post.board_ids.indexOf(b.id) : 0) + b.priority;
  return [...boards].sort((a, b) => score(b) - score(a));
}

/** Where pins of one post would go, given everything already booked plus `extra` (placements not saved yet). Saves nothing. */
async function placePins(pinIds: string[], mode: "auto" | "at" | "now", at?: Date, chosenBoards?: string[], extra: Busy[] = []) {
  const s = await getSettings();
  // A pin may be scheduled again (long-term repinning); plan() keeps repeats minGapDays / boardRepeatDays apart
  const pins = must(await db.from("pins").select("id, post_id").in("id", pinIds)) as { id: string; post_id: string }[];
  if (!pins.length) return null;
  const post = must(await db.from("posts").select("*").eq("id", pins[0].post_id).single()) as Post;
  const boards = rankBoards(post, await activeBoards(), chosenBoards);
  const since = new Date(Date.now() - 60 * 86_400_000).toISOString();
  const rows = must(await db.from("schedules").select("board_id, publish_at, status, pins(post_id)").gte("publish_at", since).neq("status", "failed"));
  // Boards that ever got this post count too, so repeats on a board stay boardRepeatDays apart
  const ever = must(await db.from("schedules").select("board_id, publish_at, pins!inner(post_id)").eq("pins.post_id", post.id).neq("status", "failed"));
  const existing = [...rows, ...ever].map((r) => ({
    boardId: r.board_id as string, postId: (r.pins as unknown as { post_id: string }).post_id, at: new Date(r.publish_at as string),
  })).concat(extra);

  const placements = plan({
    pins: pins.map((p) => ({ id: p.id, postId: p.post_id })),
    boards: boards.map((b) => ({ id: b.id, dailyCap: b.daily_cap })),
    existing, tz: s.tz, slots: s.slots, dailyCap: s.daily_cap, minGapDays: s.min_gap_days, boardRepeatDays: s.board_repeat_days,
    from: new Date(), firstAt: mode === "now" ? new Date() : mode === "at" ? at : undefined,
  });
  return { s, post, pins, boards, existing, placements };
}

export async function schedulePins(pinIds: string[], mode: "auto" | "at" | "now", at?: Date, chosenBoards?: string[]) {
  const r = await placePins(pinIds, mode, at, chosenBoards);
  if (!r) return { placed: 0, unplaced: 0, boardsFull: false, boards: 0 };
  const { s, post, pins, boards, existing, placements } = r;
  if (placements.length) {
    must(await db.from("schedules").insert(placements.map((p) => ({ pin_id: p.pinId, board_id: p.boardId, publish_at: p.at.toISOString() }))));
  }
  // Why pins were left out: every board already has this article, or no free slot within a year
  const used = new Set([...existing.filter((e) => e.postId === post.id).map((e) => e.boardId), ...placements.map((p) => p.boardId)]);
  return { placed: placements.length, unplaced: pins.length - placements.length, boardsFull: !s.board_repeat_days && boards.every((b) => used.has(b.id)), boards: boards.length };
}

/** "Fill the calendar": the next free slots for many pins of many posts, post by post in the order given, each seeing the ones before. Saves nothing. */
export async function planFill(pinIds: string[]): Promise<(Placement & { postId: string })[]> {
  const pins = must(await db.from("pins").select("id, post_id").in("id", pinIds)) as { id: string; post_id: string }[];
  const order = new Map(pinIds.map((id, i) => [id, i]));
  const byPost = new Map<string, string[]>();
  for (const p of pins.sort((a, b) => order.get(a.id)! - order.get(b.id)!)) byPost.set(p.post_id, [...(byPost.get(p.post_id) ?? []), p.id]);
  const out: (Placement & { postId: string })[] = [];
  // shortcut: reads settings, boards and bookings again for every post (a few queries each); fine for the 100 pins the page offers
  for (const [postId, ids] of byPost) {
    const r = await placePins(ids, "auto", undefined, undefined, out.map((p) => ({ boardId: p.boardId, postId: p.postId, at: p.at })));
    out.push(...(r?.placements ?? []).map((p) => ({ ...p, postId })));
  }
  return out;
}

/** Pins with no schedule still going out or already out (a failed one doesn't count), newest first. */
export async function waitingPins() {
  const rows = must(await allRows((from, to) => db.from("pins").select("id, title, description, alt_text, updated_at, post_id, posts(title, url), schedules(status)").order("created_at", { ascending: false }).order("id").range(from, to))) as unknown as
    { id: string; title: string; description: string; alt_text: string; updated_at: string; post_id: string; posts: { title: string; url: string }; schedules: { status: string }[] }[];
  return rows.filter((p) => !p.schedules.some((x) => x.status !== "failed"));
}

/** Publishes due pins. Claims each row first so two overlapping runs never post the same pin twice. */
export async function publishDue(limit = 10) {
  // A run that died mid-post leaves rows in "publishing"; the pin may or may not be live, so a person must check
  const interrupted = (await db.from("schedules").update({ status: "failed", error: "Interrupted, check Pinterest before retrying" })
    .eq("status", "publishing").lt("publish_at", new Date(Date.now() - 10 * 60_000).toISOString()).select("id")).data ?? [];
  const gaveUp = interrupted.map((r) => r.id as string); // pins that end this run failed for good: one email lists them
  const due = must(await db.from("schedules").select("*").eq("status", "scheduled").lte("publish_at", new Date().toISOString()).order("publish_at").limit(limit)) as Schedule[];
  let ok = 0, failed = 0;
  for (const s of due) {
    // publish_at becomes the claim time: the "interrupted" sweep above counts its 10 minutes from here, not from when the pin was due
    const claimed = must(await db.from("schedules").update({ status: "publishing", publish_at: new Date().toISOString() }).eq("id", s.id).eq("status", "scheduled").select("id"));
    if (!claimed.length) continue;
    try {
      const pin = must(await db.from("pins").select("*, posts(url), templates(name)").eq("id", s.pin_id).single());
      const board = must(await db.from("boards").select("pinterest_id").eq("id", s.board_id).single());
      await checkLink(pin.posts.url); // a dead or broken article is held, never posted
      const res = await createPin({
        boardId: board.pinterest_id, title: pin.title, description: pin.description,
        link: pinLink(pin.posts.url, pin.templates?.name), altText: pin.alt_text, imageUrl: pinImageUrl(pin),
      });
      must(await db.from("schedules").update({ status: "published", pinterest_pin_id: res.id, published_at: new Date().toISOString(), error: null }).eq("id", s.id));
      ok++;
    } catch (e) {
      const error = e instanceof Error ? e.message : String(e);
      const next = nextAttempt(s.attempts, new Date());
      await db.from("schedules").update({ ...next, error }).eq("id", s.id);
      if (next.status === "failed") gaveUp.push(s.id);
      failed++;
    }
  }
  if (gaveUp.length) {
    const rows = (await db.from("schedules").select("error, boards(name), pins(title)").in("id", gaveUp)).data ?? [];
    const mail = failureEmail(rows.map((r) => ({ title: (r.pins as unknown as { title: string }).title, board: (r.boards as unknown as { name: string }).name, error: r.error ?? "" })), process.env.APP_URL);
    await sendAlert(mail.subject, mail.text);
  }
  return { ok, failed };
}

/** Imports new WordPress posts; with autopilot on, drafts their pins. Used by the Sync button and the cron. */
export async function importPosts() {
  const s = await getSettings();
  const started = new Date().toISOString();
  const fresh = await syncPosts();
  must(await db.from("settings").update({ wp_last_sync: started }).eq("id", 1));
  const autopiloted: string[] = [], errors: string[] = [];
  // First sync imports the back catalogue; autopilot only acts on posts published after that.
  // Drafts only: Pinterest's developer guidelines require the user to choose each pin that gets published.
  if (s.autopilot && s.wp_last_sync) {
    for (const post of fresh) {
      try {
        if ((await makePins(post.id, undefined, true)).length) autopiloted.push(post.title);
      } catch (e) { errors.push(`${post.title}: ${e instanceof Error ? e.message : e}`); }
    }
  }
  return { imported: fresh.length, autopiloted, errors };
}

/** Cron entry: publish what is due first (so a slow import never delays it), then import. */
/**
 * Refreshes Pinterest's figures (last 90 days) on published pins not updated in the last 20 hours, oldest first.
 * Pins published over 120 days ago keep their last figures. A few per run keeps well inside Pinterest's rate limits.
 */
export async function syncResults(limit = 30) {
  const today = new Date().toISOString().slice(0, 10); // Pinterest's analytics dates are UTC
  const stale = new Date(Date.now() - 20 * 3_600_000).toISOString();
  const rows = must(await db.from("schedules").select("id, pinterest_pin_id, published_at").eq("status", "published")
    .not("pinterest_pin_id", "is", null).gte("published_at", addDays(today, -120))
    .or(`stats_at.is.null,stats_at.lt.${stale}`).order("stats_at", { ascending: true, nullsFirst: true }).limit(limit)) as { id: string; pinterest_pin_id: string; published_at: string }[];
  let updated = 0;
  for (const r of rows) {
    const start = [r.published_at.slice(0, 10), addDays(today, -89)].sort()[1]; // the later of the two
    try {
      must(await db.from("schedules").update({ ...(await pinStats(r.pinterest_pin_id, start, today)), stats_at: new Date().toISOString(), stats_error: null }).eq("id", r.id));
      updated++;
    } catch (e) {
      if (/ 429 /.test(String(e))) break; // rate limited: the next run carries on
      // a deleted pin or a refusal: try again tomorrow, not every run; the reason shows on History
      await db.from("schedules").update({ stats_at: new Date().toISOString(), stats_error: (e instanceof Error ? e.message : String(e)).slice(0, 300) }).eq("id", r.id);
    }
  }
  return { results: updated };
}

export async function tick() {
  const published = await publishDue();
  // Figures are a nice-to-have: their failure (sandbox, Pinterest down) never fails the publishing job
  const results = await syncResults().catch(() => ({ results: 0 }));
  return { ...published, ...(await importPosts()), ...results };
}

export type Measured = { pin_id: string; publish_at: string; stats_at: string; impressions: number | null; saves: number | null; outbound_clicks: number | null;
  boards: { name: string } | null; pins: { id: string; title: string; post_id: string; updated_at: string; templates: { name: string } | null } | null };

/** Published pins of the last 120 days that have Pinterest figures (the ones syncResults keeps fresh). */
export async function measuredPins(): Promise<Measured[]> {
  return must(await db.from("schedules").select("pin_id, publish_at, stats_at, impressions, saves, outbound_clicks, boards(name), pins(id, title, post_id, updated_at, templates(name))")
    .eq("status", "published").not("outbound_clicks", "is", null).gte("published_at", new Date(Date.now() - 120 * 86_400_000).toISOString()).limit(5000)) as unknown as Measured[];
}

/** Visits per pin by posting time (half hours, in the account's timezone), best first. */
export const byTime = (rows: Measured[], tz: string, min = 2) => groupBy(rows, (r) => halfHour(fmt(r.publish_at, tz, { hour: "2-digit", minute: "2-digit", hourCycle: "h23" })), min);
