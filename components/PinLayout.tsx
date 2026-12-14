import type { Box, Pin, Post } from "@/lib/db.ts";
import { fitText } from "@/lib/fit.ts";

/** The pin, drawn from its boxes on the 1000 × 1500 canvas. The server renders it to PNG (satori); the pin builder shows the same markup live. */
export const W = 1000, H = 1500;

// Bundled pin fonts (Box.font): CSS family (the same @fontsource family in the browser), files by weight, average glyph width for fitting text
export const FONTS = {
  sans: { family: "DM Sans", files: { 400: "dm-sans/files/dm-sans-latin-400-normal.woff", 700: "dm-sans/files/dm-sans-latin-700-normal.woff" }, em: 0.55, italic: false },
  soft: { family: "Fraunces", files: { 700: "fraunces/files/fraunces-latin-800-normal.woff" }, em: 0.6, italic: false },
  marker: { family: "Permanent Marker", files: { 400: "permanent-marker/files/permanent-marker-latin-400-normal.woff" }, em: 0.68, italic: false },
  serif: { family: "Playfair Display", files: { 700: "playfair-display/files/playfair-display-latin-700-italic.woff" }, em: 0.5, italic: true },
  bubble: { family: "Chewy", files: { 400: "chewy/files/chewy-latin-400-normal.woff" }, em: 0.44, italic: false },
  brush: { family: "Kaushan Script", files: { 400: "kaushan-script/files/kaushan-script-latin-400-normal.woff" }, em: 0.5, italic: false },
  script: { family: "Pacifico", files: { 400: "pacifico/files/pacifico-latin-400-normal.woff" }, em: 0.55, italic: false },
} as const;

// Used when a pin has no template: photo on top, solid band with the headline below.
export const FALLBACK: Box[] = [
  { kind: "image", x: 0, y: 0, w: 1000, h: 880 },
  { kind: "panel", x: 0, y: 880, w: 1000, h: 620, fill: "#1f5f63" },
  { kind: "headline", x: 70, y: 940, w: 860, h: 340, size: 96, min: 48, color: "#ffffff", weight: 700 },
  { kind: "subline", x: 70, y: 1290, w: 860, h: 90, size: 40, min: 28, color: "#fdf2f7" },
  { kind: "url", x: 70, y: 1400, w: 860, h: 50, size: 30, min: 24, color: "#f8dbe8", weight: 700 },
];

/** A pin's photos in slot order: its own first, then the article's (image boxes use them by `n` unless they name a `src`). */
export const photoList = (pin: Pick<Pin, "image_url">, post: Pick<Post, "image_url" | "images">) =>
  [...new Set([pin.image_url, post.image_url, ...(post.images ?? [])].filter((x): x is string => !!x))];

export function fontOf(b: Box) {
  const f = FONTS[b.font ?? "sans"] ?? FONTS.sans;
  const weights = Object.keys(f.files).map(Number) as (400 | 700)[];
  return { ...f, weight: weights.includes(b.weight ?? 400) ? b.weight ?? 400 : weights[0] };
}

export function PinLayout({ boxes, photo, text, background }: {
  boxes: Box[]; photo: (b: Box) => string | undefined; text: (b: Box) => string; background?: string;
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
        const { size } = fitText(t, b.w, b.h, b.size ?? 64, Math.min(b.min ?? 28, b.size ?? 64), b.upper ? f.em * 1.18 : f.em);
        return (
          <div key={i} style={{
            ...at, display: "flex", fontFamily: f.family, fontStyle: f.italic ? "italic" : "normal",
            alignItems: "center", justifyContent: b.align === "center" ? "center" : b.align === "right" ? "flex-end" : "flex-start",
            textAlign: b.align ?? "left", fontSize: size, lineHeight: 1.08, fontWeight: f.weight,
            color: b.color ?? "#111827", ...(b.stroke ? { WebkitTextStroke: `${b.stroke}px ${b.strokeColor ?? "#111827"}` } : {}), letterSpacing: b.spacing != null ? `${b.spacing}em` : b.kind === "headline" ? "-0.02em" : "0",
          }}>{t}</div>
        );
      })}
    </div>
  );
}
