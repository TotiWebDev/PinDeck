// Writes lib/glyphs.json: each bundled pin font's advance widths (in em) for U+0020–U+00FF, read from its .woff.
// Run after adding or changing a font in FONTS: node scripts/glyph-widths.mjs
import { readFileSync, writeFileSync } from "node:fs";
import { inflateSync } from "node:zlib";

const src = readFileSync(new URL("../components/PinLayout.tsx", import.meta.url), "utf8");
const files = [...new Set([...src.matchAll(/"([a-z-]+\/files\/[a-z0-9-]+\.woff)"/g)].map((m) => m[1]))];

function tables(buf) {
  if (buf.toString("latin1", 0, 4) !== "wOFF") throw new Error("not a woff file");
  const out = {};
  for (let i = 0, n = buf.readUInt16BE(12); i < n; i++) {
    const at = 44 + i * 20, tag = buf.toString("latin1", at, at + 4);
    const off = buf.readUInt32BE(at + 4), comp = buf.readUInt32BE(at + 8), orig = buf.readUInt32BE(at + 12);
    const raw = buf.subarray(off, off + comp);
    out[tag] = comp < orig ? inflateSync(raw) : raw;
  }
  return out;
}

/** Glyph id for a char code, from a format 4 cmap subtable (Unicode BMP). */
function glyphLookup(cmap) {
  for (let i = 0, n = cmap.readUInt16BE(2); i < n; i++) {
    const pid = cmap.readUInt16BE(4 + i * 8), eid = cmap.readUInt16BE(6 + i * 8), t = cmap.readUInt32BE(8 + i * 8);
    if (!((pid === 3 && eid === 1) || pid === 0) || cmap.readUInt16BE(t) !== 4) continue;
    const seg = cmap.readUInt16BE(t + 6) / 2, ends = t + 14, starts = ends + seg * 2 + 2, deltas = starts + seg * 2, ranges = deltas + seg * 2;
    return (c) => {
      for (let s = 0; s < seg; s++) {
        if (c > cmap.readUInt16BE(ends + s * 2)) continue;
        if (c < cmap.readUInt16BE(starts + s * 2)) return 0;
        const ro = cmap.readUInt16BE(ranges + s * 2), delta = cmap.readInt16BE(deltas + s * 2);
        if (!ro) return (c + delta) & 0xffff;
        const g = cmap.readUInt16BE(ranges + s * 2 + ro + (c - cmap.readUInt16BE(starts + s * 2)) * 2);
        return g ? (g + delta) & 0xffff : 0;
      }
      return 0;
    };
  }
  throw new Error("no unicode cmap");
}

const out = {};
for (const f of files) {
  const t = tables(readFileSync(new URL(`../node_modules/@fontsource/${f}`, import.meta.url)));
  const upm = t.head.readUInt16BE(18), metrics = t.hhea.readUInt16BE(34), glyph = glyphLookup(t.cmap);
  const advance = (g) => t.hmtx.readUInt16BE(Math.min(g, metrics - 1) * 4);
  // 0 = the font has no such glyph; the measure falls back to the font's average width
  out[f] = Array.from({ length: 224 }, (_, i) => { const g = glyph(32 + i); return g ? Math.round((advance(g) / upm) * 1000) / 1000 : 0; });
}
writeFileSync(new URL("../lib/glyphs.json", import.meta.url), JSON.stringify(out) + "\n");
console.log(`${files.length} font files → lib/glyphs.json`);
