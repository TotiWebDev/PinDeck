/** Colour contrast for the pin builder's readability check (WCAG relative luminance). */
export type RGBA = [number, number, number, number];

export function parse(c?: string): RGBA | null {
  if (!c) return null;
  const h = c.trim().match(/^#([0-9a-f]{3,8})$/i)?.[1];
  if (h) {
    const x = h.length <= 4 ? [...h].map((d) => d + d) : h.match(/../g)!;
    const [r, g, b, a = "ff"] = x.map((v) => v.padStart(2, "0"));
    return [parseInt(r, 16), parseInt(g, 16), parseInt(b, 16), parseInt(a, 16) / 255];
  }
  const m = c.match(/rgba?\(\s*([\d.]+)\s*,\s*([\d.]+)\s*,\s*([\d.]+)\s*(?:,\s*([\d.]+)\s*)?\)/i);
  return m ? [+m[1], +m[2], +m[3], m[4] === undefined ? 1 : +m[4]] : null;
}

/** `top` laid over an opaque `bottom`. */
export const over = (top: RGBA, bottom: RGBA): RGBA => [0, 1, 2].map((i) => top[i] * top[3] + bottom[i] * (1 - top[3])).concat(1) as RGBA;

const lum = ([r, g, b]: RGBA) => {
  const f = (v: number) => (v /= 255) <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
};

export function ratio(a: RGBA, b: RGBA) {
  const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p);
  return (x + 0.05) / (y + 0.05);
}
