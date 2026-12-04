// shortcut: estimates text width at ~0.55em per character instead of measuring glyphs;
// upgrade to real measurement (satori/opentype) if headlines overflow with condensed or wide brand fonts.
export function wrapCount(text: string, charsPerLine: number): number {
  let lines = 1, len = 0;
  for (const word of text.split(/\s+/).filter(Boolean)) {
    const need = len === 0 ? word.length : len + 1 + word.length;
    if (need > charsPerLine && len > 0) { lines++; len = word.length; } else len = need;
  }
  return lines;
}

/** Largest font size in [min, max] whose wrapped text fits the box; `em` is the font's average glyph width. `fits` is false if even min overflows. */
export function fitText(text: string, w: number, h: number, max: number, min: number, em = 0.55): { size: number; fits: boolean } {
  for (let size = max; size >= min; size -= 2) {
    const perLine = Math.max(1, Math.floor(w / (size * em)));
    if (wrapCount(text, perLine) * size * 1.12 <= h) return { size, fits: true };
  }
  return { size: min, fits: false };
}
