import { ImageResponse } from "next/og";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { db, type Box, type Pin, type Post, type Template } from "@/lib/db.ts";
import { fitText } from "@/lib/fit.ts";
import { COOKIE, isValidSession } from "@/lib/auth.ts";

export const runtime = "nodejs";

const W = 1000, H = 1500;
const fontFile = (file: string) => readFile(path.join(process.cwd(), "node_modules/@fontsource", file));
// Bundled pin fonts (Box.font): satori family name, files by weight, and the average glyph width used to fit text
const FONTS = {
  sans: { family: "Pin", files: { 400: "dm-sans/files/dm-sans-latin-400-normal.woff", 700: "dm-sans/files/dm-sans-latin-700-normal.woff" }, em: 0.55, italic: false },
  soft: { family: "Soft", files: { 700: "fraunces/files/fraunces-latin-800-normal.woff" }, em: 0.6, italic: false },
  marker: { family: "Marker", files: { 400: "permanent-marker/files/permanent-marker-latin-400-normal.woff" }, em: 0.68, italic: false },
  serif: { family: "Serif", files: { 700: "playfair-display/files/playfair-display-latin-700-italic.woff" }, em: 0.5, italic: true },
} as const;

// Used until you add your own Canva templates: photo on top, solid band with the headline below.
const FALLBACK: Box[] = [
  { kind: "image", x: 0, y: 0, w: 1000, h: 880 },
  { kind: "headline", x: 70, y: 940, w: 860, h: 340, size: 96, min: 48, color: "#ffffff", weight: 700 },
  { kind: "subline", x: 70, y: 1290, w: 860, h: 90, size: 40, min: 28, color: "#fdf2f7" },
  { kind: "url", x: 70, y: 1400, w: 860, h: 50, size: 30, min: 24, color: "#f8dbe8", weight: 700 },
];

async function load(url: string | null | undefined) {
  if (!url) return undefined;
  const r = await fetch(url);
  if (!r.ok) throw new Error(`Could not load ${url} (${r.status})`);
  return { type: r.headers.get("content-type") ?? "image/png", buf: await r.arrayBuffer() };
}
const dataUrl = (r?: { type: string; buf: ArrayBuffer }) => r && `data:${r.type};base64,${Buffer.from(r.buf).toString("base64")}`;

export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { data: pin } = await db.from("pins").select("*, posts(*), templates(*)").eq("id", id).single();
  if (!pin) return new Response("Not found", { status: 404 });
  const q = new URL(req.url).searchParams;
  // ?preview with h, s, img: the editor's live preview of unsaved text and photo. Owner only, never cached.
  const cookie = req.headers.get("cookie")?.match(new RegExp(`(?:^|; )${COOKIE}=([^;]+)`))?.[1];
  const preview = q.has("preview") && await isValidSession(cookie ? decodeURIComponent(cookie) : undefined);
  if (preview) {
    pin.headline = q.get("h") ?? pin.headline;
    pin.subline = q.get("s") ?? pin.subline;
    pin.image_url = q.get("img") || pin.image_url;
  }
  const post = pin.posts as Post;
  // ?t=<template id> previews this pin in another template (Templates page)
  const t = q.get("t");
  const tpl = t === "none" ? null : t ? (await db.from("templates").select("*").eq("id", t).single()).data as Template | null : pin.templates as Template | null;
  const boxes = tpl?.boxes?.length ? tpl.boxes : FALLBACK;
  // Photo 0 is the pin's own; image boxes with n = 1, 2, 3 take the article's next photos (repeating if it has fewer)
  const first = (pin as Pin).image_url ?? post.image_url;
  const photos = [...new Set([first, ...(post.images ?? [])].filter((x): x is string => !!x))];
  const pick = (n = 0) => photos.length ? photos[n % photos.length] : undefined;
  const wanted = [...new Set(boxes.filter((b) => b.kind === "image").map((b) => pick(b.n)).filter((x): x is string => !!x))];
  let loaded: (string | undefined)[], background: string | undefined, brand: ArrayBuffer | undefined;
  try {
    [loaded, background, brand] = await Promise.all([
      Promise.all(wanted.map((u) => load(u).then(dataUrl))),
      load(tpl?.background_url).then(dataUrl),
      load(tpl?.font_url).then((r) => r?.buf),
    ]);
  } catch (e) {
    // A missing photo or background must not become a broken pin on Pinterest: fail loudly instead.
    return new Response(e instanceof Error ? e.message : String(e), { status: 502 });
  }
  const photoFor = (b: Box) => loaded[wanted.indexOf(pick(b.n) ?? "")];
  const host = new URL(post.url).hostname.replace(/^www\./, "");

  // Only the fonts this layout uses are loaded; a brand font (Templates upload) replaces the sans one
  const used = new Set(boxes.filter((b) => b.kind !== "image" && b.kind !== "panel").map((b) => b.font ?? "sans"));
  const fonts: { name: string; data: ArrayBuffer | Buffer; weight: 400 | 700; style: "normal" | "italic" }[] = [];
  for (const key of used) {
    const f = FONTS[key] ?? FONTS.sans;
    for (const [w, file] of Object.entries(f.files)) {
      fonts.push({ name: f.family, data: key === "sans" && brand ? brand : await fontFile(file), weight: Number(w) as 400 | 700, style: f.italic ? "italic" : "normal" });
    }
  }

  const text = (b: Box) => {
    const t = b.kind === "headline" ? pin.headline : b.kind === "subline" ? pin.subline : host;
    return b.upper ? t.toUpperCase() : t;
  };

  return new ImageResponse(
    (
      <div style={{ width: W, height: H, display: "flex", position: "relative", background: tpl ? "#ffffff" : "#1f5f63" }}>
        {background ? <img src={background} width={W} height={H} style={{ position: "absolute", left: 0, top: 0 }} /> : null}
        {boxes.map((b, i) => {
          const at = { position: "absolute" as const, left: b.x, top: b.y, width: b.w, height: b.h };
          if (b.kind === "panel") return <div key={i} style={{ ...at, background: b.fill ?? "#ffffff", borderRadius: b.radius ?? 0, ...(b.shadow ? { boxShadow: b.shadow } : {}) }} />; // satori rejects boxShadow: undefined
          if (b.kind === "image") {
            const src = photoFor(b);
            return src ? <img key={i} src={src} width={b.w} height={b.h} style={{ ...at, objectFit: "cover", borderRadius: b.radius ?? 0 }} /> : null;
          }
          const t = text(b);
          if (!t) return null;
          const f = FONTS[b.font ?? "sans"] ?? FONTS.sans;
          const weights = Object.keys(f.files).map(Number) as (400 | 700)[];
          const weight = weights.includes(b.weight ?? 400) ? b.weight ?? 400 : weights[0];
          const { size } = fitText(t, b.w, b.h, b.size ?? 64, b.min ?? 28, b.upper ? f.em * 1.18 : f.em);
          return (
            <div key={i} style={{
              ...at, display: "flex", fontFamily: f.family, fontStyle: f.italic ? "italic" : "normal",
              alignItems: "center", justifyContent: b.align === "center" ? "center" : b.align === "right" ? "flex-end" : "flex-start",
              textAlign: b.align ?? "left", fontSize: size, lineHeight: 1.08, fontWeight: weight,
              color: b.color ?? "#111827", letterSpacing: b.spacing != null ? `${b.spacing}em` : b.kind === "headline" ? "-0.02em" : "0",
            }}>{t}</div>
          );
        })}
      </div>
    ),
    { width: W, height: H, fonts, headers: { "Cache-Control": preview ? "private, no-store" : "public, max-age=300, s-maxage=86400" } },
  );
}
