import { db, getSettings, must } from "./db.ts";

// trim + || : a pasted space or an empty value would otherwise send requests to the wrong host
const API = () => (process.env.PINTEREST_API_BASE?.trim() || "https://api.pinterest.com/v5").replace(/\/$/, "");
// Sandbox tokens come from the sandbox host (Pinterest sandbox docs), so the token URL follows the API base.
const TOKEN_URL = () => `${API()}/oauth/token`;
// Only what the app calls: list/create boards, create pins, read the username
// pins:read too: Pinterest refuses POST /pins without it. *_secret: list secret boards and pin to them.
// boards:write_secret is left out: the app only ever creates public boards.
export const SCOPES = "boards:read,boards:read_secret,boards:write,pins:read,pins:read_secret,pins:write,pins:write_secret,user_accounts:read";
export const redirectUri = () => `${process.env.APP_URL}/api/pinterest/callback`;

export function authorizeUrl(state: string): string {
  const q = new URLSearchParams({
    client_id: process.env.PINTEREST_APP_ID!, redirect_uri: redirectUri(),
    response_type: "code", scope: SCOPES, state,
  });
  return `https://www.pinterest.com/oauth/?${q}`;
}

async function tokenRequest(body: Record<string, string>) {
  const basic = Buffer.from(`${process.env.PINTEREST_APP_ID}:${process.env.PINTEREST_APP_SECRET}`).toString("base64");
  const res = await fetch(TOKEN_URL(), {
    method: "POST",
    headers: { Authorization: `Basic ${basic}`, "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams(body),
  });
  const json = await res.json();
  if (!res.ok) throw new Error(`Pinterest token error: ${json.message ?? res.status}`);
  await db.from("settings").update({
    pinterest_access_token: json.access_token,
    ...(json.refresh_token ? { pinterest_refresh_token: json.refresh_token } : {}),
    pinterest_token_expires_at: new Date(Date.now() + json.expires_in * 1000).toISOString(),
  }).eq("id", 1);
  // Separate write: it fails harmlessly until migration 0011 adds the column
  if (json.refresh_token_expires_in) await db.from("settings").update({ pinterest_refresh_expires_at: new Date(Date.now() + json.refresh_token_expires_in * 1000).toISOString() }).eq("id", 1);
  return json.access_token as string;
}

export const exchangeCode = (code: string) =>
  tokenRequest({ grant_type: "authorization_code", code, redirect_uri: redirectUri() });

async function token(): Promise<string> {
  // A token pasted from the developer portal (e.g. the 30-day sandbox token) wins over the OAuth one
  if (process.env.PINTEREST_ACCESS_TOKEN?.trim()) return process.env.PINTEREST_ACCESS_TOKEN.trim();
  const s = await getSettings();
  if (!s.pinterest_access_token) throw new Error("Pinterest is not connected (Settings → Connect Pinterest).");
  const expires = s.pinterest_token_expires_at ? Date.parse(s.pinterest_token_expires_at) : 0;
  if (expires - Date.now() > 10 * 60_000) return s.pinterest_access_token;
  if (!s.pinterest_refresh_token) throw new Error("Pinterest token expired; reconnect in Settings.");
  return tokenRequest({ grant_type: "refresh_token", refresh_token: s.pinterest_refresh_token });
}

async function api<T>(path: string, init: RequestInit = {}): Promise<T> {
  const res = await fetch(API() + path, {
    ...init,
    headers: { Authorization: `Bearer ${await token()}`, "Content-Type": "application/json", ...init.headers },
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(`Pinterest ${res.status} from ${new URL(API()).host}: ${json.message ?? "request failed"}`);
  return json as T;
}

export async function fetchUsername(): Promise<string> {
  const me = await api<{ username: string }>("/user_account");
  await db.from("settings").update({ pinterest_username: me.username }).eq("id", 1);
  return me.username;
}

/** Pulls every board into the boards table; keeps local settings (active, caps, categories). */
export async function syncBoards(): Promise<number> {
  let bookmark: string | undefined;
  const all: { id: string; name: string; description?: string }[] = [];
  do {
    const q = new URLSearchParams({ page_size: "250", privacy: "PUBLIC_AND_SECRET", ...(bookmark ? { bookmark } : {}) });
    const page = await api<{ items: typeof all; bookmark?: string }>(`/boards?${q}`);
    all.push(...page.items);
    bookmark = page.bookmark ?? undefined;
  } while (bookmark);
  if (all.length) {
    must(await db.from("boards").upsert(
      all.map((b) => ({ pinterest_id: b.id, name: b.name, description: b.description ?? "", synced_at: new Date().toISOString() })),
      { onConflict: "pinterest_id" },
    ));
  }
  return all.length;
}

/** "N boards synced", plus why it can be 0: Trial access uses the sandbox, whose boards are separate from your real ones. */
export const boardsSynced = (n: number) =>
  `${n} boards synced from Pinterest.${!n && API().includes("sandbox") ? " The sandbox (Trial access) starts with no boards and can't see your real ones: create a board below." : ""}`;

export const createBoard = (name: string) =>
  api<{ id: string }>("/boards", { method: "POST", body: JSON.stringify({ name, privacy: "PUBLIC" }) });

export async function createPin(p: { boardId: string; title: string; description: string; link: string; altText: string; imageUrl: string }) {
  return api<{ id: string }>("/pins", {
    method: "POST",
    body: JSON.stringify({
      board_id: p.boardId, title: p.title.slice(0, 100), description: p.description.slice(0, 500),
      link: p.link, alt_text: p.altText.slice(0, 500),
      media_source: { source_type: "image_url", url: p.imageUrl },
    }),
  });
}

export type PinStats = { impressions: number; saves: number; pin_clicks: number; outbound_clicks: number };

/** Pinterest's totals for one pin between two UTC dates ('YYYY-MM-DD'; start at most 90 days back). Needs pins:read + boards:read. */
export async function pinStats(pinId: string, start: string, end: string): Promise<PinStats> {
  const q = new URLSearchParams({ start_date: start, end_date: end, metric_types: "IMPRESSION,SAVE,PIN_CLICK,OUTBOUND_CLICK" });
  const json = await api<Record<string, { summary_metrics?: Record<string, number> }>>(`/pins/${encodeURIComponent(pinId)}/analytics?${q}`);
  const m = Object.values(json)[0]?.summary_metrics ?? {}; // keyed by app type: "all" when not split
  return { impressions: m.IMPRESSION ?? 0, saves: m.SAVE ?? 0, pin_clicks: m.PIN_CLICK ?? 0, outbound_clicks: m.OUTBOUND_CLICK ?? 0 };
}
