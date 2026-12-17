import type { Box, Pin, Post } from "@/lib/db.ts";
import { fitText, measure } from "@/lib/fit.ts";

/** The pin, drawn from its boxes on the 1000 × 1500 canvas. The server renders it to PNG (satori); the pin builder shows the same markup live. */
export const W = 1000, H = 1500;

// Bundled pin fonts (Box.font): CSS family (the same @fontsource family in the browser), files by weight, average glyph width for fitting text
export const FONTS = {
  marker: { family: "Permanent Marker", files: { 400: "permanent-marker/files/permanent-marker-latin-400-normal.woff" }, em: 0.68, italic: false, group: "Display" },
  bubble: { family: "Chewy", files: { 400: "chewy/files/chewy-latin-400-normal.woff" }, em: 0.44, italic: false, group: "Display" },
  script: { family: "Pacifico", files: { 400: "pacifico/files/pacifico-latin-400-normal.woff" }, em: 0.55, italic: false, group: "Script" },
  montserrat: { family: "Montserrat", files: { 400: "montserrat/files/montserrat-latin-400-normal.woff", 700: "montserrat/files/montserrat-latin-700-normal.woff" }, em: 0.6, italic: false, group: "Sans" },
  poppins: { family: "Poppins", files: { 400: "poppins/files/poppins-latin-400-normal.woff", 700: "poppins/files/poppins-latin-700-normal.woff" }, em: 0.6, italic: false, group: "Sans" },
  caveat: { family: "Caveat", files: { 400: "caveat/files/caveat-latin-400-normal.woff", 700: "caveat/files/caveat-latin-700-normal.woff" }, em: 0.42, italic: false, group: "Favourites" },
  quicksand: { family: "Quicksand", files: { 400: "quicksand/files/quicksand-latin-400-normal.woff", 700: "quicksand/files/quicksand-latin-700-normal.woff" }, em: 0.56, italic: false, group: "Favourites" },
  archivo: { family: "Archivo Black", files: { 400: "archivo-black/files/archivo-black-latin-400-normal.woff" }, em: 0.68, italic: false, group: "Display" },
  // the template's uploaded font; files come from the template, not node_modules
  brand: { family: "Brand font", files: { 400: "" }, em: 0.58, italic: false, group: "Brand" },
} as const;

// Used when a pin has no template: photo on top, solid band with the headline below.
export const FALLBACK: Box[] = [
  { kind: "image", x: 0, y: 0, w: 1000, h: 880 },
  { kind: "panel", x: 0, y: 880, w: 1000, h: 620, fill: "#1f5f63" },
  { kind: "headline", font: "bubble", x: 70, y: 940, w: 860, h: 340, size: 120, min: 48, color: "#ffffff", weight: 700 },
  { kind: "subline", font: "poppins", x: 70, y: 1290, w: 860, h: 90, size: 40, min: 28, color: "#fdf2f7" },
  { kind: "url", font: "poppins", x: 70, y: 1400, w: 860, h: 50, size: 30, min: 24, color: "#f8dbe8", weight: 700 },
];

/** A pin's photos in slot order: its own first, then the article's (image boxes use them by `n` unless they name a `src`). */
export const photoList = (pin: Pick<Pin, "image_url">, post: Pick<Post, "image_url" | "images">) =>
  [...new Set([pin.image_url, post.image_url, ...(post.images ?? [])].filter((x): x is string => !!x))];

/** A text box's font key: Poppins when it names none, or one that was retired (older layouts keep loading). */
export const fontKey = (b: Box): keyof typeof FONTS => b.font && b.font in FONTS ? b.font : "poppins";

export function fontOf(b: Box) {
  const f = FONTS[fontKey(b)];
  const weights = Object.keys(f.files).map(Number) as (400 | 700)[];
  return { ...f, weight: weights.includes(b.weight ?? 400) ? b.weight ?? 400 : weights[0] };
}

/** Width of a text box's words in its font, capitals and letter spacing (the same spacing PinLayout draws). */
export function measureBox(b: Box) {
  const f = fontOf(b);
  return measure((f.files as Record<number, string>)[f.weight], f.em, !!b.upper, b.spacing ?? (b.kind === "headline" ? -0.02 : 0));
}

/**
 * A template with an uploaded font: boxes that pick "Brand font" use it; older layouts that never pick it
 * use it for every text box that names no font. The server renderer and the browser previews share this rule.
 */
export const withBrandFont = (boxes: Box[], hasBrand: boolean) =>
  hasBrand && !boxes.some((b) => b.font === "brand") ? boxes.map((b) => (b.font ? b : { ...b, font: "brand" as const })) : boxes;

/** `brandFamily`: the CSS family the brand font is loaded under (browser previews give each template its own). */
export function PinLayout({ boxes, photo, text, background, brandFamily }: {
  boxes: Box[]; photo: (b: Box) => string | undefined; text: (b: Box) => string; background?: string; brandFamily?: string;
}) {
  return (
    <div style={{ width: W, height: H, display: "flex", position: "relative", overflow: "hidden", background: "#ffffff" }}>
      {background ? <img src={background} width={W} height={H} alt="" style={{ position: "absolute", left: 0, top: 0 }} /> : null}
      {boxes.map((b, i) => {
        const at = { position: "absolute" as const, left: b.x, top: b.y, width: b.w, height: b.h };
        if (b.kind === "panel") return <div key={i} style={{ ...at, background: b.fill ?? "#ffffff", borderRadius: b.radius ?? 0, ...(b.shadow ? { boxShadow: b.shadow } : {}) }} />; // satori rejects boxShadow: undefined
        if (b.kind === "image") {
          const src = photo(b);
          return src
            ? <img key={i} src={src} width={b.w} height={b.h} alt="" style={{ ...at, objectFit: "cover", objectPosition: b.pos ?? "50% 50%", borderRadius: b.radius ?? 0 }} />
            : <div key={i} style={{ ...at, background: "#e9eaee", borderRadius: b.radius ?? 0 }} />;
        }
        const raw = text(b);
        const t = b.upper ? raw.toUpperCase() : raw;
        if (!t) return null;
        const f = fontOf(b);
        const { size } = fitText(t, b.w, b.h, b.size ?? 64, Math.min(b.min ?? 28, b.size ?? 64), measureBox(b));
        return (
          <div key={i} style={{
            ...at, display: "flex", fontFamily: brandFamily && fontKey(b) === "brand" ? brandFamily : f.family, fontStyle: f.italic ? "italic" : "normal",
            alignItems: "center", justifyContent: b.align === "center" ? "center" : b.align === "right" ? "flex-end" : "flex-start",
            textAlign: b.align ?? "left", fontSize: size, lineHeight: 1.08, fontWeight: f.weight,
            color: b.color ?? "#111827", ...(b.stroke ? { WebkitTextStroke: `${b.stroke}px ${b.strokeColor ?? "#111827"}` } : {}), letterSpacing: b.spacing != null ? `${b.spacing}em` : b.kind === "headline" ? "-0.02em" : "0",
          }}>{t}</div>
        );
      })}
    </div>
  );
}
