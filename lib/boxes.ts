import type { Box } from "./db.ts";

const KINDS = ["image", "headline", "subline", "tagline", "text", "url", "panel"] as const;
const FONTS = ["sans", "soft", "marker", "serif", "bubble", "brush", "script", "montserrat", "poppins", "cormorant", "lobster", "caveat", "quicksand", "bebas", "abril", "archivo", "brand"] as const;
const COLOR = /^(#[0-9a-f]{3,8}|rgba?\(\s*[\d.]+\s*,\s*[\d.]+\s*,\s*[\d.]+\s*(,\s*[\d.]+\s*)?\))$/i;
const SHADOW = /^[\d\s.pxrgba(),#a-f-]{1,80}$/i;
const num = (v: unknown, min: number, max: number) => (typeof v === "number" && isFinite(v) ? Math.round(Math.min(max, Math.max(min, v)) * 100) / 100 : undefined);

/**
 * Keeps only what the pin renderer understands, from a layout sent by the browser (pin builder, Templates JSON).
 * Colours and shadows end up in CSS, and image `src` is fetched by the server, so it must be one of `photos`.
 */
export function cleanBoxes(raw: unknown, photos: string[] = []): Box[] {
  if (!Array.isArray(raw)) throw new Error("The layout must be a list of boxes.");
  return raw.slice(0, 40).flatMap((b): Box[] => {
    if (!b || typeof b !== "object" || !KINDS.includes(b.kind)) return [];
    const x = num(b.x, -1000, 2000), y = num(b.y, -1500, 3000), w = num(b.w, 4, 3000), h = num(b.h, 4, 4500);
    if (x === undefined || y === undefined || w === undefined || h === undefined) return [];
    const out: Box = { kind: b.kind, x, y, w, h };
    const set = <K extends keyof Box>(k: K, v: Box[K] | undefined) => { if (v !== undefined) out[k] = v; };
    set("size", num(b.size, 8, 400)); set("min", num(b.min, 8, 400)); set("spacing", num(b.spacing, -0.1, 0.5));
    set("radius", num(b.radius, 0, 1000)); set("n", num(b.n, 0, 30));
    if (typeof b.color === "string" && COLOR.test(b.color)) out.color = b.color;
    if (typeof b.fill === "string" && COLOR.test(b.fill)) out.fill = b.fill;
    if (typeof b.strokeColor === "string" && COLOR.test(b.strokeColor)) out.strokeColor = b.strokeColor;
    set("stroke", num(b.stroke, 0, 30));
    if (b.kind === "text" && typeof b.text === "string") out.text = b.text.replace(/\s+/g, " ").slice(0, 100);
    if (typeof b.shadow === "string" && SHADOW.test(b.shadow)) out.shadow = b.shadow;
    if (["left", "center", "right"].includes(b.align)) out.align = b.align;
    if (b.weight === 400 || b.weight === 700) out.weight = b.weight;
    if (FONTS.includes(b.font)) out.font = b.font;
    if (b.upper === true) out.upper = true;
    if (typeof b.src === "string" && photos.includes(b.src)) out.src = b.src;
    if (typeof b.pos === "string" && /^(100|\d{1,2})% (100|\d{1,2})%$/.test(b.pos)) out.pos = b.pos;
    return [out];
  });
}
