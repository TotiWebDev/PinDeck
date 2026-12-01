import type { Pin } from "./db.ts";

/** Public URL Pinterest downloads the rendered pin from; `v` busts caches after edits. */
export const pinImageUrl = (pin: Pick<Pin, "id" | "updated_at">) =>
  `${process.env.APP_URL}/api/pins/${pin.id}/image?v=${Date.parse(pin.updated_at)}`;
