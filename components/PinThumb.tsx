"use client";
import { useEffect, useRef, useState } from "react";
import "@/components/pinFonts.ts";
import type { Box } from "@/lib/db.ts";
import { FALLBACK, H, PinLayout, W, withBrandFont } from "@/components/PinLayout.tsx";

/** A pin drawn in the browser at the width of its box: the same layout the server renders, without a server round trip. */
/** `font`: the template's uploaded font, loaded under a family of its own (`fontId`) so templates with different fonts don't clash. */
export function PinThumb({ boxes, background, photos, text, host, label, font, fontId }: {
  boxes: Box[]; background: string | null; photos: string[]; text: Record<"headline" | "subline" | "tagline", string>; host: string; label: string;
  font?: string | null; fontId?: string;
}) {
  const box = useRef<HTMLSpanElement>(null);
  const [k, setK] = useState(0);
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setK(el.clientWidth / W));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const photo = (b: Box) => b.src || (photos.length ? photos[(b.n ?? 0) % photos.length] : undefined);
  const words = (b: Box) => (b.kind === "text" ? b.text ?? "" : b.kind === "headline" || b.kind === "subline" || b.kind === "tagline" ? text[b.kind] : host);
  const family = font ? `Brand ${fontId}` : undefined;
  return (
    <span ref={box} className="pinthumb" role="img" aria-label={label}>
      {font ? <style>{`@font-face{font-family:${JSON.stringify(family)};src:url(${JSON.stringify(font)})}`}</style> : null}
      {k ? (
        <span style={{ width: W, height: H, transform: `scale(${k})`, transformOrigin: "0 0", position: "absolute", left: 0, top: 0 }}>
          <PinLayout boxes={withBrandFont(boxes.length ? boxes : FALLBACK, !!font)} photo={photo} background={background ?? undefined} text={words} brandFamily={family} />
        </span>
      ) : null}
    </span>
  );
}
