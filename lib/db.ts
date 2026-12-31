import { createClient } from "@supabase/supabase-js";
import { cache } from "react";

// Server-only client with the service role key. Never import this from a client component.
// Placeholders keep builds working where the env vars are missing (preview deploys); /api/health names what is missing.
export const db = createClient(process.env.SUPABASE_URL || "https://missing-supabase-url.invalid", process.env.SUPABASE_SERVICE_ROLE_KEY || "missing", {
  auth: { persistSession: false },
});

export type Settings = {
  tz: string; slots: string[]; daily_cap: number; min_gap_days: number; board_repeat_days: number; pins_per_post: number;
  autopilot: boolean; voice: string; pinterest_username: string | null;
  pinterest_access_token: string | null; pinterest_refresh_token: string | null;
  pinterest_token_expires_at: string | null; wp_last_sync: string | null;
  brand_colors: string[] | null; last_tick_at: string | null; last_tick_error: string | null;
};
export type Board = { id: string; pinterest_id: string; name: string; description: string; active: boolean; priority: number; daily_cap: number; categories: string[] };
export type Box = {
  kind: "image" | "headline" | "subline" | "tagline" | "text" | "url" | "panel"; x: number; y: number; w: number; h: number;
  size?: number; min?: number; color?: string; align?: "left" | "center" | "right"; weight?: 400 | 700;
  font?: keyof typeof import("@/components/PinLayout.tsx").FONTS; upper?: boolean; spacing?: number; // text: bundled font, capitals, letter spacing in em
  text?: string; stroke?: number; strokeColor?: string; // text: the words of a "text" box (same on every pin); outline width in px and colour
  n?: number; src?: string;                        // image: n 0 = the pin's photo, 1, 2, 3 = the article's next photos; src = a chosen photo
  pos?: string;                                    // image: focal point kept in view when cropped, "x% y%"
  fill?: string; radius?: number; shadow?: string; // panel (and image corners): colour, corner radius, CSS box-shadow
};
export type Template = { id: string; name: string; background_url: string | null; font_url: string | null; boxes: Box[]; active: boolean };
export type Post = { id: string; wp_id: number | null; images: string[]; url: string; title: string; excerpt: string; content_text: string; headings?: string[] | null; image_url: string | null; categories: string[]; board_ids: string[]; published_at: string | null };
export type Pin = { id: string; post_id: string; template_id: string | null; image_url: string | null; headline: string; subline: string; tagline: string; title: string; description: string; alt_text: string; updated_at: string; boxes: Box[] | null };
export type Schedule = { id: string; pin_id: string; board_id: string; publish_at: string; status: "scheduled" | "publishing" | "published" | "failed"; attempts: number; pinterest_pin_id: string | null; error: string | null; published_at: string | null };

/** Throws on a Supabase error so callers never silently act on missing data. */
export function must<T>(r: { data: T; error: { message: string } | null }): NonNullable<T> {
  if (r.error) throw new Error(r.error.message);
  // data is null for writes without .select(); .single() reads already error when the row is missing
  return r.data as NonNullable<T>;
}

/**
 * Every row of a query: Supabase's API returns at most 1,000 rows per request, so read 1,000 at a time until a short page.
 * `query(from, to)` must end in .range(from, to) after an order that is stable (end with "id").
 */
export async function allRows<T>(query: (from: number, to: number) => PromiseLike<{ data: T[] | null; error: { message: string } | null }>, size = 1000) {
  const data: T[] = [];
  for (let from = 0; ; from += size) {
    const r = await query(from, from + size - 1);
    if (r.error) return { data, error: r.error };
    data.push(...(r.data ?? []));
    if ((r.data ?? []).length < size) return { data, error: null };
  }
}

// cache(): the layout and the page both ask for settings; one query per request serves both
export const getSettings = cache(async (): Promise<Settings> => must(await db.from("settings").select("*").eq("id", 1).single()));
