/** Snapping for the pin builder: box edges and centres pull to the canvas edges and centre and to the other boxes. */
export type Rect = { x: number; y: number; w: number; h: number };

/** Candidate lines on one axis: the canvas start, centre and end, then each other box's start, centre and end. */
export const lines = (others: Rect[], size: number, axis: "x" | "y") =>
  [0, size / 2, size, ...others.flatMap((o) => axis === "x" ? [o.x, o.x + o.w / 2, o.x + o.w] : [o.y, o.y + o.h / 2, o.y + o.h])];

/** The smallest shift (within tol) that puts one of `points` on one of `cands`; `at` is that line, for the guide. */
export function nearest(points: number[], cands: number[], tol: number): { d: number; at?: number } {
  let d = Infinity, at: number | undefined;
  for (const p of points) for (const c of cands) if (Math.abs(c - p) <= tol && Math.abs(c - p) < Math.abs(d)) { d = c - p; at = c; }
  return at === undefined ? { d: 0 } : { d, at };
}

/** A moved box, snapped on both axes; gx / gy are the guide lines to draw. */
export function snapMove(r: Rect, others: Rect[], W: number, H: number, tol: number) {
  const sx = nearest([r.x, r.x + r.w / 2, r.x + r.w], lines(others, W, "x"), tol);
  const sy = nearest([r.y, r.y + r.h / 2, r.y + r.h], lines(others, H, "y"), tol);
  return { x: Math.round(r.x + sx.d), y: Math.round(r.y + sy.d), gx: sx.at, gy: sy.at };
}

/** A box resized from handle `dir` (any of n, s, e, w) by dx, dy; the moving edges snap. Never smaller than 20. */
export function snapResize(b: Rect, dir: string, dx: number, dy: number, others: Rect[], W: number, H: number, tol: number) {
  let { x, y, w, h } = b, gx: number | undefined, gy: number | undefined;
  const xs = lines(others, W, "x"), ys = lines(others, H, "y");
  if (dir.includes("e")) { const s = nearest([b.x + b.w + dx], xs, tol); w = b.w + dx + s.d; gx = s.at; }
  if (dir.includes("w")) { const s = nearest([b.x + dx], xs, tol); x = b.x + dx + s.d; w = b.w - (x - b.x); gx = s.at; }
  if (dir.includes("s")) { const s = nearest([b.y + b.h + dy], ys, tol); h = b.h + dy + s.d; gy = s.at; }
  if (dir.includes("n")) { const s = nearest([b.y + dy], ys, tol); y = b.y + dy + s.d; h = b.h - (y - b.y); gy = s.at; }
  if (w < 20) { if (dir.includes("w")) x = b.x + b.w - 20; w = 20; }
  if (h < 20) { if (dir.includes("n")) y = b.y + b.h - 20; h = 20; }
  return { x: Math.round(x), y: Math.round(y), w: Math.round(w), h: Math.round(h), gx, gy };
}
