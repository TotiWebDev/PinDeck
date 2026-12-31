"use server";
import { monthsLabel } from "@/lib/season.ts";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { accounts, checkLogin, COOKIE, currentLogin, forgetAccounts, hashPassword, normUser, passwordOk, sessionToken, type Login } from "@/lib/auth.ts";
import { db, getSettings, must, type Box } from "@/lib/db.ts";
import { cleanBoxes } from "@/lib/boxes.ts";
import { byTime, importPosts, importUrls, makePins, measuredPins, planFill, publishDue, regeneratePin, duplicatePin, schedulePins, waitingPins } from "@/lib/pipeline.ts";
import { bestTimes } from "@/lib/results.ts";
import { boardsSynced, createBoard, fetchUsername, syncBoards } from "@/lib/pinterest.ts";
import { zonedToUtc } from "@/lib/time.ts";
import { BUILT_IN } from "@/lib/styles.ts";
import { pinImagePath, thumbOf } from "@/lib/pinimage.ts";
import { sendAlert } from "@/lib/alert.ts";
import { describePhoto } from "@/lib/gemini.ts";

const str = (f: FormData, k: string, max = 2000) => String(f.get(k) ?? "").trim().slice(0, max);
const int = (f: FormData, k: string, min: number, max: number) => Math.min(max, Math.max(min, Math.round(Number(f.get(k)) || min)));
const list = (f: FormData, k: string) => str(f, k).split(",").map((x) => x.trim()).filter(Boolean);

/** Server actions are public endpoints, so each one checks the session itself (the proxy only guards pages). */
async function guard(): Promise<Login> {
  const me = await currentLogin((await cookies()).get(COOKIE)?.value);
  if (!me) redirect("/login");
  return me;
}

async function setSession(l: Login) {
  forgetAccounts(); // a login was just saved or changed
  (await cookies()).set(COOKIE, await sessionToken(l), { httpOnly: true, secure: true, sameSite: "lax", path: "/", maxAge: 60 * 60 * 24 * 30 });
}

/** Runs a mutation and comes back to `back` with ?ok= or ?error=, so failures show on the page instead of an error screen. */
async function run(back: string | (() => string), fn: () => Promise<string | void>) {
  await guard();
  let msg: string, key = "ok";
  try { msg = (await fn()) ?? "Saved."; } catch (e) { key = "error"; msg = e instanceof Error ? e.message : String(e); }
  revalidatePath("/", "layout");
  const to = typeof back === "string" ? back : back(); // a function when the page depends on what fn made
  redirect(`${to}${to.includes("?") ? "&" : "?"}${key}=${encodeURIComponent(msg)}`);
}

export async function login(form: FormData) {
  if (!(await accounts()).length) redirect("/login?error=setup");
  const me = await checkLogin(str(form, "username", 200), str(form, "password", 200));
  if (!me) { await new Promise((r) => setTimeout(r, 1000)); redirect("/login?error=1"); } // slows password guessing
  await setSession(me);
  redirect("/");
}

/* ---------- Account (Settings): everyone with a login shares the same blog, boards and pins ---------- */

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** Account changes need the signed-in person's password again, so an open laptop is not enough. */
async function confirmMe(form: FormData): Promise<Login> {
  const me = await guard();
  if (!(await passwordOk(me, str(form, "current", 200)))) { await new Promise((r) => setTimeout(r, 1000)); throw new Error("Your current password is not right."); }
  // The Vercel login becomes a saved one first, so adding or changing anything never locks its owner out
  if (me.id !== "env") return me;
  const saved = must(await db.from("logins").insert({ email: me.email, password_hash: await hashPassword(me.password_hash) }).select("*").single()) as Login;
  await setSession(saved); // right away: from now on only saved logins work, even if the rest of this change fails
  return saved;
}

function newPassword(form: FormData) {
  const pw = str(form, "password", 200);
  if (pw.length < 10) throw new Error("Use a password of at least 10 characters.");
  if (form.has("repeat") && pw !== str(form, "repeat", 200)) throw new Error("The two new passwords don’t match.");
  return pw;
}

async function freeEmail(form: FormData) {
  const email = normUser(str(form, "email", 200));
  if (!EMAIL.test(email)) throw new Error("That doesn’t look like an email address.");
  if (must(await db.from("logins").select("id").eq("email", email)).length) throw new Error(`${email} already has a login.`);
  return email;
}

export async function changeEmail(form: FormData) {
  await run("/settings", async () => {
    const email = await freeEmail(form), me = await confirmMe(form);
    const saved = must(await db.from("logins").update({ email }).eq("id", me.id).select("*").single()) as Login;
    await setSession(saved); // this browser stays signed in, other sessions of this login end
    return `You now log in with ${email}.`;
  });
}

export async function changePassword(form: FormData) {
  await run("/settings", async () => {
    const pw = newPassword(form), me = await confirmMe(form);
    const saved = must(await db.from("logins").update({ password_hash: await hashPassword(pw) }).eq("id", me.id).select("*").single()) as Login;
    await setSession(saved);
    return "Password changed. Other browsers signed in with your login are logged out.";
  });
}

export async function addLogin(form: FormData) {
  await run("/settings", async () => {
    const pw = newPassword(form), email = await freeEmail(form);
    await confirmMe(form);
    must(await db.from("logins").insert({ email, password_hash: await hashPassword(pw) }));
    forgetAccounts();
    return `${email} can now log in. Send them the password yourself; they can change it in Settings.`;
  });
}

export async function removeLogin(form: FormData) {
  await run("/settings", async () => {
    const me = await guard(), id = str(form, "login_id", 64);
    if (id === me.id) throw new Error("You can’t remove your own login.");
    must(await db.from("logins").delete().eq("id", id));
    forgetAccounts();
    return "Login removed. That person is logged out.";
  });
}

export async function logout() {
  (await cookies()).delete(COOKIE);
  redirect("/login");
}

export async function syncWordPress() {
  await run("/posts", async () => {
    const r = await importPosts();
    return `${r.imported} new posts imported.${r.autopiloted.length ? ` Pins drafted for ${r.autopiloted.length}; review and schedule them in Studio.` : ""}`;
  });
}

export async function syncPinterestBoards() {
  await run("/boards", async () => { await fetchUsername(); return boardsSynced(await syncBoards()); });
}

/** Deletes everything stored from Pinterest: tokens, username, boards, and (by cascade) every schedule and the publishing history. Drafted pins stay. */
export async function disconnectPinterest() {
  await run("/settings", async () => {
    must(await db.from("settings").update({
      pinterest_access_token: null, pinterest_refresh_token: null, pinterest_token_expires_at: null, pinterest_username: null,
    }).eq("id", 1));
    must(await db.from("boards").delete().not("id", "is", null));
    return "Pinterest disconnected and its stored data deleted. Also remove Boardcast Studio under Pinterest → Settings → Security and logins → Apps.";
  });
}

export async function addBoard(form: FormData) {
  await run("/boards", async () => {
    const name = str(form, "name", 50);
    if (!name) throw new Error("Give the board a name.");
    await createBoard(name);
    await syncBoards();
    return `Board “${name}” created on Pinterest.`;
  });
}

export async function createPinsForPost(form: FormData) {
  await guard();
  const postId = str(form, "post_id", 64);
  let failed: string | undefined;
  // A second click (or a second tab) must not write a second set of pins
  const has = must(await db.from("pins").select("id").eq("post_id", postId).limit(1));
  try { if (!has.length) await makePins(postId); } catch (e) { failed = e instanceof Error ? e.message : String(e); }
  redirect(`/studio/${postId}${failed ? `?error=${encodeURIComponent(failed)}` : ""}`);
}

/** Step 1 of Create pins: article URLs become posts with their photos; optionally Gemini drafts their pins. */
export async function createFromUrls(form: FormData) {
  await guard();
  const urls = [...new Set(str(form, "urls", 40000).split(/\s+/).filter((u) => /^https?:\/\//i.test(u)))];
  if (!urls.length) redirect("/create?error=" + encodeURIComponent("Paste at least one link that starts with https://"));
  if (urls.length > 20) redirect("/create?error=" + encodeURIComponent(`${urls.length} links: add up to 20 at a time.`));
  const { ids, errors } = await importUrls(urls);
  if (form.get("draft") === "on" && ids.length) {
    const pinned = new Set(must(await db.from("pins").select("post_id").in("post_id", ids)).map((p) => p.post_id));
    const count = int(form, "count", 1, 10);
    for (const id of ids.filter((id) => !pinned.has(id))) {
      try { await makePins(id, count); } catch (e) { errors.push(`Pins for a post: ${e instanceof Error ? e.message : e}`); break; } // a Gemini error usually repeats
    }
  }
  revalidatePath("/", "layout");
  const err = errors.length ? `&error=${encodeURIComponent(errors.slice(0, 3).join(" · ") + (errors.length > 3 ? ` (+${errors.length - 3} more)` : ""))}` : "";
  if (ids.length === 1 && !errors.length) redirect(`/studio/${ids[0]}`);
  redirect(ids.length ? `/posts?filter=review&ok=${encodeURIComponent(`${ids.length} pages added. Open each one to pick its photo and check its pins.`)}${err}` : `/create?${err.slice(1)}`);
}

export async function addVariation(form: FormData) {
  const postId = str(form, "post_id", 64);
  await run(`/studio/${postId}`, async () => { await makePins(postId, 1); return "Variation added."; });
}

export async function regenerate(form: FormData) {
  await run(`/studio/${str(form, "post_id", 64)}?pin=${str(form, "pin_id", 64)}`, async () => { await regeneratePin(str(form, "pin_id", 64), str(form, "hint", 200).trim()); return "New copy written."; });
}

export async function duplicate(form: FormData) {
  const postId = str(form, "post_id", 64);
  let pinId = str(form, "pin_id", 64);
  await run(() => `/studio/${postId}?pin=${pinId}`, async () => { pinId = await duplicatePin(pinId); return "Pin duplicated with new words."; });
}

/**
 * Studio Save: writes the pin and answers with what was stored, without re-rendering the page.
 * No revalidatePath here: in a server action it re-renders the whole Studio page (every query) inside the response.
 */
export async function savePin(form: FormData): Promise<{ error?: string; stamp?: string; photo?: string; boxes?: Box[] | null }> {
  await guard();
  const pinId = str(form, "pin_id", 64);
  try {
    const pin = must(await db.from("pins").select("template_id, image_url, posts(id, images, image_url)").eq("id", pinId).single());
    const post = pin.posts as unknown as { id: string; images: string[] | null; image_url: string | null };
    // An uploaded photo joins the article's photos, so every pin of the article can use it
    const photo = await upload(form.get("photo"), "photos", /\.(png|jpe?g|webp)$/i);
    const images = [...(post.images ?? []), ...(photo ? [photo] : [])];
    if (photo) must(await db.from("posts").update({ images }).eq("id", post.id));
    const template_id = str(form, "template_id", 64) || null;
    // boxes: the pin builder's layout; missing means unchanged, and a new style without edits follows that style
    let boxes: Box[] | null | undefined = template_id !== pin.template_id ? null : undefined;
    const raw = str(form, "boxes", 100_000);
    if (raw) {
      let parsed: unknown;
      try { parsed = JSON.parse(raw); } catch { throw new Error("The pin layout could not be read. Reload and try again."); }
      const list = Array.isArray(parsed) ? parsed.map((b) => (b?.src === "upload" ? { ...b, src: photo } : b)) : parsed;
      const allowed = [...images, pin.image_url, post.image_url].filter((x): x is string => !!x);
      // Photos picked from other articles: allowed only if some article really has them (the renderer fetches every src)
      const foreign = Array.isArray(list) ? list.map((b) => b?.src).filter((u): u is string => typeof u === "string" && !allowed.includes(u)) : [];
      if (foreign.length) {
        allowed.push(...await knownPhotos(foreign));
      }
      boxes = cleanBoxes(list, allowed);
    }
    const stamp = new Date().toISOString();
    must(await db.from("pins").update({
      headline: str(form, "headline", 80), subline: str(form, "subline", 100), tagline: str(form, "tagline", 40), title: str(form, "title", 100),
      description: str(form, "description", 500), alt_text: str(form, "alt_text", 500),
      template_id, ...(boxes !== undefined ? { boxes: boxes?.length ? boxes : null } : {}),
      updated_at: stamp,
    }).eq("id", pinId));
    return { stamp, photo: photo ?? undefined, boxes: boxes === undefined ? undefined : boxes?.length ? boxes : null };
  } catch (e) {
    return { error: e instanceof Error ? e.message : String(e) };
  }
}

/** Pins of a post that are not in the schedule (scheduled ones are locked). */
async function draftPins(postId: string) {
  const pins = must(await db.from("pins").select("id").eq("post_id", postId)).map((p) => p.id);
  const live = new Set(pins.length ? must(await db.from("schedules").select("pin_id, status").in("pin_id", pins)).filter((x) => x.status !== "failed").map((x) => x.pin_id) : []);
  return pins.filter((id) => !live.has(id));
}

/** Studio "Apply to all pins": every unscheduled pin of the post takes this template, dropping its own layout edits. */
export async function applyStyleToAll(form: FormData) {
  const postId = str(form, "post_id", 64);
  await run(`/studio/${postId}?pin=${str(form, "pin_id", 64)}`, async () => {
    const ids = await draftPins(postId);
    if (ids.length) must(await db.from("pins").update({ template_id: str(form, "template_id", 64) || null, boxes: null, updated_at: new Date().toISOString() }).in("id", ids));
    return `Template applied to ${ids.length} ${ids.length === 1 ? "pin" : "pins"}.`;
  });
}

/** Studio "Rewrite all": new Gemini copy for every unscheduled pin of the post, one after another. */
export async function regenerateAll(form: FormData) {
  const postId = str(form, "post_id", 64);
  await run(`/studio/${postId}?pin=${str(form, "pin_id", 64)}`, async () => {
    const ids = await draftPins(postId);
    const hint = str(form, "hint", 200).trim();
    for (const id of ids) await regeneratePin(id, hint);
    return `New copy written for ${ids.length} ${ids.length === 1 ? "pin" : "pins"}.`;
  });
}

/** Studio photo picker, "Other articles" tab: the photos of the 200 newest other articles, loaded only when the tab opens. */
export async function otherPhotos(postId: string): Promise<{ id: string; title: string; photos: string[] }[]> {
  await guard();
  const rows = must(await db.from("posts").select("id, title, images, image_url").neq("id", postId).order("published_at", { ascending: false }).limit(200)) as { id: string; title: string; images: string[] | null; image_url: string | null }[];
  return rows.map((p) => ({ id: p.id, title: p.title, photos: [...new Set([p.image_url, ...(p.images ?? [])].filter((x): x is string => !!x))] })).filter((p) => p.photos.length);
}

const failed = (e: unknown) => ({ error: e instanceof Error ? e.message : String(e) }); // production hides thrown action errors, so return them

/** Studio "Save as template": the pin's layout becomes a new active template. Chosen photos are dropped (each article fills the slots). */
export async function saveAsTemplate(name: string, layout: string, from: string): Promise<{ style?: { id: string; name: string; boxes: Box[]; background_url: string | null }; error?: string }> {
  await guard();
  try {
    const boxes = cleanBoxes(JSON.parse(layout));
    if (!boxes.length) throw new Error("This pin has nothing to save.");
    const base = from ? (await db.from("templates").select("background_url, font_url").eq("id", from).maybeSingle()).data : null;
    const style = must(await db.from("templates").insert({
      name: name.trim().slice(0, 80) || "Untitled", boxes, active: true, background_url: base?.background_url ?? null, font_url: base?.font_url ?? null,
    }).select("id, name, boxes, background_url").single());
    revalidatePath("/templates");
    return { style };
  } catch (e) { return failed(e); }
}

/** The given photo URLs that some article has. Reads only the matching posts, not every post's photo list (~250 KB). */
async function knownPhotos(urls: string[]): Promise<string[]> {
  const arr = `{${urls.map((u) => JSON.stringify(u)).join(",")}}`; // a quoted Postgres array literal, so commas or braces in a URL can't break the filter
  const [byMain, byList] = await Promise.all([
    db.from("posts").select("image_url").in("image_url", urls),
    db.from("posts").select("images").overlaps("images", arr),
  ]);
  const found = new Set([...must(byMain).map((p) => p.image_url as string), ...must(byList).flatMap((p) => (p.images ?? []) as string[])]);
  return urls.filter((u) => found.has(u));
}

/** Studio "Write from photo": Gemini describes the photo. Only photos of known articles, since the server fetches them. */
export async function altFromPhoto(postId: string, photo: string): Promise<{ text?: string; error?: string }> {
  await guard();
  try {
    if (!(await knownPhotos([photo])).length) throw new Error("Save the pin first, then write the alt text from its photo.");
    const post = must(await db.from("posts").select("title").eq("id", postId).single());
    const r = await fetch(photo);
    if (!r.ok) throw new Error(`Could not load the photo (${r.status}).`);
    // Sent as is (no sharp here: importing it put ~19 MB into every page's Vercel function). Blog photos are WebP, JPEG or PNG.
    const type = (r.headers.get("content-type") ?? "").split(";")[0].trim().toLowerCase();
    if (!["image/jpeg", "image/png", "image/webp", "image/heic", "image/heif"].includes(type)) throw new Error(`Gemini can't read this photo's format (${type || "unknown"}).`);
    const data = Buffer.from(await r.arrayBuffer());
    if (data.length > 15_000_000) throw new Error("The photo is too large to describe (over 15 MB).");
    return { text: await describePhoto({ data, type }, post.title) };
  } catch (e) { return failed(e); }
}

const HEX = /^#[0-9a-f]{6}$/i;

/** Adds one brand colour from the pin builder without leaving the page, so unsaved pin edits stay. Returns the new list. */
export async function addBrandColor(color: string): Promise<string[]> {
  await guard();
  if (!HEX.test(color)) throw new Error("Not a colour.");
  const now = (await getSettings()).brand_colors ?? [];
  const next = [...new Set([...now, color.toLowerCase()])].slice(0, 12);
  must(await db.from("settings").update({ brand_colors: next }).eq("id", 1));
  return next;
}

export async function deletePin(form: FormData) {
  const base = `/studio/${str(form, "post_id", 64)}`, id = str(form, "pin_id", 64), keep = str(form, "keep", 64);
  // stay on the pin that was open, unless that is the one going away
  await run(str(form, "back", 200) || (keep && keep !== id ? `${base}?pin=${keep}` : base), async () => {
    // deleting would silently cancel a schedule (or drop a published pin from History): unschedule first
    const live = must(await db.from("schedules").select("id").eq("pin_id", id).neq("status", "failed").limit(1));
    if (live.length) throw new Error("This pin is scheduled or published. Unschedule it first, then delete it.");
    must(await db.from("pins").delete().eq("id", id));
    return "Pin deleted.";
  });
}

export async function schedule(form: FormData) {
  await run(str(form, "back", 200) || `/studio/${str(form, "post_id", 64)}?step=schedule`, async () => {
    const s = await getSettings();
    const mode = (["auto", "at", "now"].includes(str(form, "mode")) ? str(form, "mode") : "auto") as "auto" | "at" | "now";
    const at = mode === "at" ? zonedToUtc(str(form, "date", 10), str(form, "time", 5), s.tz) : undefined;
    if (at && (isNaN(at.getTime()) || at < new Date())) throw new Error("Pick a date and time in the future.");
    const pinIds = form.getAll("pin_ids").map(String);
    if (!pinIds.length) throw new Error("Tick at least one pin.");
    const r = await schedulePins(pinIds, mode, at, form.getAll("board_ids").map(String).filter(Boolean));
    if (mode === "now") await publishDue();
    const why = !r.boards ? "there is no active board: sync or add boards on the Boards page"
      : r.boardsFull ? `this article already has a pin on ${r.boards === 1 ? "the only board" : `all ${r.boards} boards`} you can use, and repeats on a board are off. Set “Days before a board repeats an article” in Settings, add a board, or tick another one`
      : "no free slot in the next year under your daily limits and gaps";
    return `${r.placed} pins scheduled.${r.unplaced ? ` ${r.unplaced} could not be placed: ${why}.` : ""}`;
  });
}

/** "Fill the calendar": schedules the ticked waiting pins into the next free slots (planned again now, so nothing collides). */
export async function fillCalendar(form: FormData) {
  await run("/calendar", async () => {
    const picked = new Set(form.getAll("pin_ids").map(String));
    const ids = (await waitingPins()).map((p) => p.id).filter((id) => picked.has(id)); // a pin scheduled meanwhile is left alone
    if (!ids.length) throw new Error("Tick at least one pin.");
    const placed = await planFill(ids);
    if (placed.length) must(await db.from("schedules").insert(placed.map((p) => ({ pin_id: p.pinId, board_id: p.boardId, publish_at: p.at.toISOString() }))));
    return `${placed.length} pins scheduled.${ids.length > placed.length ? ` ${ids.length - placed.length} could not be placed under your daily limits and gaps.` : ""}`;
  });
}

export async function reschedule(form: FormData) {
  await run(str(form, "back", 200) || "/calendar", async () => {
    const s = await getSettings();
    const at = zonedToUtc(str(form, "date", 10), str(form, "time", 5), s.tz);
    if (isNaN(at.getTime())) throw new Error("Invalid date or time.");
    must(await db.from("schedules").update({ publish_at: at.toISOString(), board_id: str(form, "board_id", 64), status: "scheduled", attempts: 0, error: null })
      .eq("id", str(form, "schedule_id", 64)).in("status", ["scheduled", "failed"]));
    return "Moved.";
  });
}

/** Calendar "Publish now": moves the pin to now (on the board picked in the form) and publishes what is due. */
export async function publishNow(form: FormData) {
  await run(str(form, "back", 200) || "/calendar", async () => {
    const id = str(form, "schedule_id", 64);
    must(await db.from("schedules").update({ publish_at: new Date().toISOString(), board_id: str(form, "board_id", 64), status: "scheduled", attempts: 0, error: null })
      .eq("id", id).in("status", ["scheduled", "failed"]));
    await publishDue();
    const r = must(await db.from("schedules").select("status, error").eq("id", id).single());
    if (r.status !== "published") throw new Error(r.error ? `Not published: ${r.error}` : "Not published yet; it will go out at the next publishing run (a minute after each posting time).");
    return "Published to Pinterest.";
  });
}

export async function unschedule(form: FormData) {
  await run(str(form, "back", 200) || "/calendar", async () => {
    must(await db.from("schedules").delete().eq("id", str(form, "schedule_id", 64)).in("status", ["scheduled", "failed"]));
    return "Removed from the calendar.";
  });
}

/** Retries every failed pin except interrupted ones, which may already be live on Pinterest (a person checks those). */
export async function retryAll(form: FormData) {
  await run(str(form, "back", 200) || "/", async () => {
    const ids = must(await db.from("schedules").select("id, error").eq("status", "failed"))
      .filter((x) => !String(x.error ?? "").startsWith("Interrupted")).map((x) => x.id);
    if (!ids.length) return "Nothing to retry.";
    must(await db.from("schedules").update({ status: "scheduled", attempts: 0, error: null, publish_at: new Date().toISOString() }).in("id", ids).eq("status", "failed"));
    const r = await publishDue(ids.length);
    return r.failed ? `${r.ok} published, ${r.failed} failed again: see the error.` : `${r.ok} published.`;
  });
}

export async function retry(form: FormData) {
  await run(str(form, "back", 200) || "/history", async () => {
    must(await db.from("schedules").update({ status: "scheduled", attempts: 0, error: null, publish_at: new Date().toISOString() })
      .eq("id", str(form, "schedule_id", 64)).eq("status", "failed"));
    const r = await publishDue();
    return r.failed ? "Retried — it failed again, see the error." : "Published.";
  });
}

export async function updateBoard(form: FormData) {
  await run("/boards", async () => {
    must(await db.from("boards").update({
      active: form.get("active") === "on", priority: int(form, "priority", 1, 3),
      daily_cap: int(form, "daily_cap", 1, 20), categories: list(form, "categories"),
    }).eq("id", str(form, "board_id", 64)));
  });
}

/** Settings "Send a test alert": checks the email set-up end to end. */
export async function testAlert() {
  await run("/settings", async () => {
    const r = await sendAlert("test alert", "This is a test. When a pin can’t be published after its retries, or the publishing job fails, you’ll get an email like this.");
    if (!r.sent) throw new Error(`Alert not sent: ${r.why}.`);
    return "Test alert sent. Check your inbox (and spam).";
  });
}

export async function saveSettings(form: FormData) {
  await run("/settings", async () => {
    const tz = str(form, "tz", 64);
    try { new Intl.DateTimeFormat("en", { timeZone: tz }); } catch { throw new Error(`Unknown timezone "${tz}".`); }
    const slots = list(form, "slots");
    if (!slots.length || !slots.every((t) => /^([01]\d|2[0-3]):[0-5]\d$/.test(t))) throw new Error("Times must look like 08:00, 12:30.");
    must(await db.from("settings").update({
      tz, slots, daily_cap: int(form, "daily_cap", 1, 50), min_gap_days: int(form, "min_gap_days", 0, 60), board_repeat_days: int(form, "board_repeat_days", 0, 365),
      pins_per_post: int(form, "pins_per_post", 1, 10), autopilot: form.get("autopilot") === "on", voice: str(form, "voice", 1000),
      brand_colors: [...new Set(list(form, "brand_colors").map((c) => c.toLowerCase()))].filter((c) => HEX.test(c)).slice(0, 12),
    }).eq("id", 1));
  });
}

async function upload(file: FormDataEntryValue | null, folder: string, allowed: RegExp): Promise<string | undefined> {
  if (!(file instanceof File) || !file.size) return undefined;
  if (!allowed.test(file.name)) throw new Error(`${file.name}: file type not allowed.`);
  if (file.size > 4 * 1024 * 1024) throw new Error(`${file.name}: larger than 4 MB.`); // matches bodySizeLimit in next.config.ts
  const key = `${folder}/${crypto.randomUUID()}-${file.name.replace(/[^\w.-]/g, "_")}`;
  must(await db.storage.from("templates").upload(key, file, { contentType: file.type || undefined }));
  return db.storage.from("templates").getPublicUrl(key).data.publicUrl;
}

export async function saveTemplate(form: FormData) {
  const back = str(form, "back", 200);
  await run(back.startsWith("/templates") ? back : "/templates", async () => {
    let boxes: Box[];
    try { boxes = cleanBoxes(JSON.parse(str(form, "boxes", 100_000) || "[]")); } catch { throw new Error("The layout could not be read. Reload and try again."); }
    const background_url = await upload(form.get("background"), "backgrounds", /\.(png|jpe?g)$/i);
    const font_url = await upload(form.get("font"), "fonts", /\.(ttf|otf|woff)$/i); // the renderer cannot read woff2
    const id = str(form, "template_id", 64);
    const row = { name: str(form, "name", 80) || "Untitled", boxes, active: form.get("active") === "on", ...(background_url ? { background_url } : {}), ...(font_url ? { font_url } : {}) };
    must(id ? await db.from("templates").update(row).eq("id", id) : await db.from("templates").insert(row));
    // Pin images are cached by URL, and the URL carries the pin's updated_at: new stamp, new image
    if (id) must(await db.from("pins").update({ updated_at: new Date().toISOString() }).eq("template_id", id)); // own layouts still take its background and font
    return "Template saved.";
  });
}

/** Saves the ready-made layouts as ordinary templates, once each, so they can be previewed, edited and switched off. */
export async function addBuiltInStyles() {
  await run("/templates", async () => {
    const have = new Set(must(await db.from("templates").select("name")).map((t) => t.name));
    const rows = BUILT_IN.filter((t) => !have.has(t.name)).map((t) => ({ ...t, active: true }));
    if (rows.length) must(await db.from("templates").insert(rows));
    return rows.length ? `${rows.length} styles added. New pins rotate through every active template.` : "The built-in styles are already here.";
  });
}

export type Hit = { kind: "Page" | "Article" | "Pin" | "Board"; label: string; sub: string; href: string; img?: string };

/** Top-bar search: a few articles, pins and boards whose title or name contains the words. */
export async function search(query: string): Promise<Hit[]> {
  await guard();
  const q = String(query).trim().slice(0, 80).replace(/[%_\\]/g, "");
  if (q.length < 2) return [];
  const like = `%${q}%`;
  const [posts, pins, boards] = await Promise.all([
    db.from("posts").select("id, title, published_at").ilike("title", like).order("published_at", { ascending: false }).limit(5),
    db.from("pins").select("id, title, updated_at, post_id, posts(title)").ilike("title", like).order("updated_at", { ascending: false }).limit(5),
    db.from("boards").select("id, name").ilike("name", like).order("name").limit(4),
  ]);
  return [
    ...must(posts).map((p): Hit => ({ kind: "Article", label: p.title, sub: "Open its pins", href: `/studio/${p.id}` })),
    ...(must(pins) as unknown as { id: string; title: string; updated_at: string; post_id: string; posts: { title: string } }[])
      .map((p): Hit => ({ kind: "Pin", label: p.title, sub: p.posts.title, href: `/studio/${p.post_id}?pin=${p.id}`, img: thumbOf(pinImagePath(p)) })),
    ...must(boards).map((b): Hit => ({ kind: "Board", label: b.name, sub: "Its pins on the calendar", href: `/calendar?board=${b.id}` })),
  ];
}

/** A post's season: "auto" (guess from its title), "none" (not seasonal) or the ticked months 1-12. */
export async function setSeason(form: FormData) {
  const back = str(form, "back", 300);
  await run(back.startsWith("/") ? back : "/posts", async () => {
    const mode = str(form, "mode", 10);
    const months = [...new Set(form.getAll("month").map(Number).filter((m) => Number.isInteger(m) && m >= 1 && m <= 12))].sort((a, b) => a - b);
    const peak = mode === "auto" ? null : mode === "none" ? [] : months.length ? months : null;
    must(await db.from("posts").update({ peak_months: peak }).eq("id", str(form, "post_id", 64)));
    return peak === null ? "Season set to automatic." : peak.length ? `Season saved: ${monthsLabel(peak)}.` : "Marked as not seasonal.";
  });
}

/** History's bulk bar: `op` is the button pressed; `ids` the ticked schedules. Each op only touches rows in a state it applies to. */
export async function bulkSchedules(form: FormData) {
  const back = str(form, "back", 300);
  await run(back.startsWith("/") ? back : "/history", async () => {
    const ids = [...new Set(form.getAll("ids").map(String))].slice(0, 500);
    if (!ids.length) throw new Error("Tick at least one pin.");
    const op = str(form, "op", 12);
    if (op === "move") {
      const board = str(form, "board_id", 64);
      if (!board) throw new Error("Pick a board to move them to.");
      const n = must(await db.from("schedules").update({ board_id: board }).in("id", ids).eq("status", "scheduled").select("id")).length;
      return `${n} pins moved to another board.`;
    }
    if (op === "shift") {
      const days = Math.round(Number(form.get("days")));
      if (!days || Math.abs(days) > 90) throw new Error("Shift by between 1 and 90 days, earlier (−) or later.");
      const rows = must(await db.from("schedules").select("id, publish_at").in("id", ids).eq("status", "scheduled")) as { id: string; publish_at: string }[];
      const moved = rows.map((r) => ({ id: r.id, at: new Date(Date.parse(r.publish_at) + days * 86_400_000) }));
      if (moved.some((m) => m.at < new Date())) throw new Error("That would move some pins into the past. Shift them later, or fewer days.");
      for (const m of moved) must(await db.from("schedules").update({ publish_at: m.at.toISOString() }).eq("id", m.id).eq("status", "scheduled"));
      return `${moved.length} pins moved ${Math.abs(days)} ${Math.abs(days) === 1 ? "day" : "days"} ${days > 0 ? "later" : "earlier"}.`;
    }
    if (op === "remove") {
      const n = must(await db.from("schedules").delete().in("id", ids).in("status", ["scheduled", "failed"]).select("id")).length;
      return `${n} pins taken off the calendar. Pins with no other date wait in the calendar’s tray.`;
    }
    if (op === "retry") {
      // Interrupted pins may already be live on Pinterest: those are left for a person to check one by one
      const rows = must(await db.from("schedules").select("id, error").in("id", ids).eq("status", "failed")) as { id: string; error: string | null }[];
      const ok = rows.filter((r) => !String(r.error ?? "").startsWith("Interrupted")).map((r) => r.id);
      if (!ok.length) throw new Error("Nothing to retry: interrupted pins may already be on Pinterest, so check and retry those one at a time.");
      must(await db.from("schedules").update({ status: "scheduled", attempts: 0, error: null, publish_at: new Date().toISOString() }).in("id", ok).eq("status", "failed"));
      const r = await publishDue(ok.length);
      return `${r.ok} published${r.failed ? `, ${r.failed} failed again` : ""}${rows.length > ok.length ? `; ${rows.length - ok.length} interrupted left to check` : ""}.`;
    }
    throw new Error("Unknown action.");
  });
}

/** Settings: replaces the daily times with the best ones from the pins' own results (worked out again here, not taken from the form). */
export async function useBestTimes() {
  await run("/settings", async () => {
    const s = await getSettings();
    const times = bestTimes(byTime(await measuredPins(), s.tz), s.slots.length);
    if (!times.length) throw new Error("Not enough results yet to choose posting times.");
    must(await db.from("settings").update({ slots: times }).eq("id", 1));
    return `Daily times set to ${times.join(", ")}.`;
  });
}
