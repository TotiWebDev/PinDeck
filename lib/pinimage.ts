import type { Pin } from "./db.ts";

/** Path of the rendered pin; `v` busts caches after edits. Pages use it as is, Pinterest gets pinImageUrl. */
export const pinImagePath = (pin: Pick<Pin, "id" | "updated_at">) => `/api/pins/${pin.id}/image?v=${Date.parse(pin.updated_at)}`;

export const pinImageUrl = (pin: Pick<Pin, "id" | "updated_at">) => `${process.env.APP_URL}${pinImagePath(pin)}`;

/**
 * The link a published pin points to: the article with UTM tags, so Analytics shows Pinterest visits per template.
 * Tags the article already has are kept.
 */
export function pinLink(url: string, template?: string | null) {
  const u = new URL(url);
  const set = (k: string, v: string) => { if (!u.searchParams.has(k)) u.searchParams.set(k, v); };
  set("utm_source", "pinterest");
  set("utm_medium", "social");
  set("utm_campaign", "boardcast");
  set("utm_content", (template ?? "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "custom");
  return u.toString();
}
