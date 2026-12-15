import glyphs from "./glyphs.json" with { type: "json" };

/** Width of a string in em (multiply by font size for px). */
export type Measure = (s: string) => number;

/** Real advance widths from a bundled font file (lib/glyphs.json); `fallback` em for glyphs it lacks and for fonts not in the table. */
export function measure(file: string | undefined, fallback: number, upper = false, spacing = 0): Measure {
  const w = file ? (glyphs as Record<string, number[]>)[file] : undefined;
  // shortcut: ignores kerning, a percent or two on most words; measure with the real font if tight boxes still overflow
  return (s) => {
    const t = upper ? s.toUpperCase() : s;
    let sum = 0;
    for (const ch of t) sum += (w?.[ch.charCodeAt(0) - 32] || (upper && !w ? fallback * 1.18 : fallback)) + spacing;
    return sum;
  };
}

/** Lines the text wraps to at `maxEm` wide, breaking on spaces only. */
export function wrapCount(text: string, maxEm: number, m: Measure): number {
  let lines = 1, line = "";
  for (const word of text.split(/\s+/).filter(Boolean)) {
    const next = line ? `${line} ${word}` : word;
    if (line && m(next) > maxEm) { lines++; line = word; } else line = next;
  }
  return lines;
}

/** Largest font size in [min, max] whose wrapped text fits the box. `fits` is false if even min overflows. */
export function fitText(text: string, w: number, h: number, max: number, min: number, m: Measure = measure(undefined, 0.55)): { size: number; fits: boolean } {
  for (let size = max; size >= min; size -= 2) {
    if (wrapCount(text, w / size, m) * size * 1.12 <= h) return { size, fits: true };
  }
  return { size: min, fits: false };
}
