"use client";
import { useEffect, useRef, useState } from "react";
import "@/components/pinFonts.ts";
import type { Box } from "@/lib/db.ts";
import { FALLBACK, H, PinLayout, W } from "@/components/PinLayout.tsx";

/** A pin drawn in the browser at the width of its box: the same layout the server renders, without a server round trip. */
export function PinThumb({ boxes, background, photos, text, host, label }: {
  boxes: Box[]; background: string | null; photos: string[]; text: Record<"headline" | "subline" | "tagline", string>; host: string; label: string;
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
  return (
    <span ref={box} className="pinthumb" role="img" aria-label={label}>
      {k ? (
        <span style={{ width: W, height: H, transform: `scale(${k})`, transformOrigin: "0 0", position: "absolute", left: 0, top: 0 }}>
          <PinLayout boxes={boxes.length ? boxes : FALLBACK} photo={photo} background={background ?? undefined} text={words} />
        </span>
      ) : null}
    </span>
  );
}
