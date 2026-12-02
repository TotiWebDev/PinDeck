import type { Pin } from "./db.ts";

/** Path of the rendered pin; `v` busts caches after edits. Pages use it as is, Pinterest gets pinImageUrl. */
export const pinImagePath = (pin: Pick<Pin, "id" | "updated_at">) => `/api/pins/${pin.id}/image?v=${Date.parse(pin.updated_at)}`;

export const pinImageUrl = (pin: Pick<Pin, "id" | "updated_at">) => `${process.env.APP_URL}${pinImagePath(pin)}`;
