import { ImageResponse } from "next/og";
import { readFile } from "node:fs/promises";
import path from "node:path";
import sharp from "sharp";
import { THUMB_W } from "@/lib/pinimage.ts";
import { db, type Box, type Pin, type Post, type Template } from "@/lib/db.ts";
import { FALLBACK, FONTS, H, PinLayout, W, fontKey, photoList, withBrandFont } from "@/components/PinLayout.tsx";

export const runtime = "nodejs";

const fontFile = (file: string) => readFile(path.join(process.cwd(), "node_modules/@fontsource", file));

async function load(url: string | null | undefined) {
  if (!url) return undefined;
  const r = await fetch(url);
  if (!r.ok) throw new Error(`Could not load ${url} (${r.status})`);
  const type = r.headers.get("content-type") ?? "";
  const buf = await r.arrayBuffer();
  if (!type.startsWith("image/") || /^image\/(png|jpeg)/.test(type)) return { type: type || "image/png", buf }; // fonts pass through too
  // The renderer draws only PNG and JPEG; WebP, AVIF etc. come out as an empty box, so convert them
  const jpg = await sharp(Buffer.from(buf)).rotate().jpeg({ quality: 88 }).toBuffer();
  return { type: "image/jpeg", buf: jpg.buffer.slice(jpg.byteOffset, jpg.byteOffset + jpg.byteLength) as ArrayBuffer };
}
const dataUrl = (r?: { type: string; buf: ArrayBuffer }) => r && `data:${r.type};base64,${Buffer.from(r.buf).toString("base64")}`;

export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { data: pin } = await db.from("pins").select("*, posts(*), templates(*)").eq("id", id).single();
  if (!pin) return new Response("Not found", { status: 404 });
  const q = new URL(req.url).searchParams;
  const post = pin.posts as Post;
  // ?t=<template id> previews this pin in another template (Templates page)
  const t = q.get("t");
  const tpl = t === "none" ? null : t ? (await db.from("templates").select("*").eq("id", t).single()).data as Template | null : pin.templates as Template | null;
  // The pin's own layout (pin builder) wins, except when ?t= asks for a template
  const boxes = !t && (pin as Pin).boxes?.length ? (pin as Pin).boxes! : tpl?.boxes?.length ? tpl.boxes : FALLBACK;
  // Photo 0 is the pin's own; image boxes with n = 1, 2, 3 take the article's next photos (repeating if it has fewer)
  const photos = photoList(pin as Pin, post);
  const pick = (n = 0) => photos.length ? photos[n % photos.length] : undefined;
  const source = (b: Box) => b.src || pick(b.n);
  const wanted = [...new Set(boxes.filter((b) => b.kind === "image").map(source).filter((x): x is string => !!x))];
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
  const photoFor = (b: Box) => loaded[wanted.indexOf(source(b) ?? "")];
  const host = new URL(post.url).hostname.replace(/^www\./, "");

  // Only the fonts this layout uses are loaded. "Brand font" is the template's upload (Poppins without one)
  const drawn = withBrandFont(boxes, !!brand);
  const used = new Set(drawn.filter((b) => b.kind !== "image" && b.kind !== "panel").map(fontKey));
  const fonts: { name: string; data: ArrayBuffer | Buffer; weight: 400 | 700; style: "normal" | "italic" }[] = [];
  for (const key of used) {
    const f = FONTS[key];
    for (const [w, file] of Object.entries(f.files)) {
      fonts.push({ name: f.family, data: key === "brand" ? brand ?? await fontFile(FONTS.poppins.files[400]) : await fontFile(file), weight: Number(w) as 400 | 700, style: f.italic ? "italic" : "normal" });
    }
  }

  const text = (b: Box) => b.kind === "headline" ? pin.headline : b.kind === "subline" ? pin.subline : b.kind === "tagline" ? pin.tagline ?? "" : b.kind === "text" ? b.text ?? "" : host;

  // The URL changes whenever the pin or its template is saved (?v=), so browsers and the CDN can keep it for a year
  const headers = { "Cache-Control": "public, max-age=31536000, immutable" };
  const image = new ImageResponse(<PinLayout boxes={drawn} photo={photoFor} text={text} background={background} />, { width: W, height: H, fonts, headers });
  if (q.get("w") !== String(THUMB_W)) return image;
  const small = await sharp(Buffer.from(await image.arrayBuffer())).resize(THUMB_W).jpeg({ quality: 80 }).toBuffer();
  return new Response(new Uint8Array(small), { headers: { ...headers, "Content-Type": "image/jpeg" } });
}
