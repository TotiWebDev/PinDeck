import { ImageResponse } from "next/og";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { db, type Box, type Pin, type Post, type Template } from "@/lib/db.ts";
import { fitText } from "@/lib/fit.ts";
import { COOKIE, isValidSession } from "@/lib/auth.ts";

export const runtime = "nodejs";

const W = 1000, H = 1500;
const fontFile = (w: number) => readFile(path.join(process.cwd(), `node_modules/@fontsource/dm-sans/files/dm-sans-latin-${w}-normal.woff`));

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
  let photo: string | undefined, background: string | undefined, brand: ArrayBuffer | undefined;
  try {
    [photo, background, brand] = await Promise.all([
      load((pin as Pin).image_url ?? post.image_url).then(dataUrl),
      load(tpl?.background_url).then(dataUrl),
      load(tpl?.font_url).then((r) => r?.buf),
    ]);
  } catch (e) {
    // A missing photo or background must not become a broken pin on Pinterest: fail loudly instead.
    return new Response(e instanceof Error ? e.message : String(e), { status: 502 });
  }
  const host = new URL(post.url).hostname.replace(/^www\./, "");

  const fonts: { name: string; data: ArrayBuffer | Buffer; weight: 400 | 700 }[] = [
    { name: "Pin", data: await fontFile(400), weight: 400 },
    { name: "Pin", data: await fontFile(700), weight: 700 },
  ];
  if (brand) {
    // Brand font from Canva: one file used for every weight
    fonts.splice(0, 2, { name: "Pin", data: brand, weight: 400 }, { name: "Pin", data: brand, weight: 700 });
  }

  const text = (b: Box) => (b.kind === "headline" ? pin.headline : b.kind === "subline" ? pin.subline : host);

  return new ImageResponse(
    (
      <div style={{ width: W, height: H, display: "flex", position: "relative", background: tpl ? "#ffffff" : "#1f5f63", fontFamily: "Pin" }}>
        {background ? <img src={background} width={W} height={H} style={{ position: "absolute", left: 0, top: 0 }} /> : null}
        {boxes.map((b, i) => {
          if (b.kind === "image") {
            return photo ? <img key={i} src={photo} width={b.w} height={b.h} style={{ position: "absolute", left: b.x, top: b.y, objectFit: "cover" }} /> : null;
          }
          const t = text(b);
          if (!t) return null;
          const { size } = fitText(t, b.w, b.h, b.size ?? 64, b.min ?? 28);
          return (
            <div key={i} style={{
              position: "absolute", left: b.x, top: b.y, width: b.w, height: b.h, display: "flex",
              alignItems: "center", justifyContent: b.align === "center" ? "center" : b.align === "right" ? "flex-end" : "flex-start",
              textAlign: b.align ?? "left", fontSize: size, lineHeight: 1.1, fontWeight: b.weight ?? 400, color: b.color ?? "#111827",
              letterSpacing: b.kind === "headline" ? "-0.02em" : "0",
            }}>{t}</div>
          );
        })}
      </div>
    ),
    { width: W, height: H, fonts, headers: { "Cache-Control": preview ? "private, no-store" : "public, max-age=300, s-maxage=86400" } },
  );
}
