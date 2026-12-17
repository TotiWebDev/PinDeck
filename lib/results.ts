// Pin results: totals and "what works" breakdowns from the figures stored on each published schedule.

export type Stats = { impressions: number | null; saves: number | null; outbound_clicks: number | null };
export type Group = { label: string; pins: number; impressions: number; saves: number; clicks: number; perPin: number };

const has = (r: Stats) => r.outbound_clicks !== null; // null = Pinterest figures not fetched yet

/** Sums over the pins that have figures; `pins` counts only those. */
export function totals(rows: Stats[]) {
  const t = { pins: 0, impressions: 0, saves: 0, clicks: 0 };
  for (const r of rows.filter(has)) { t.pins++; t.impressions += r.impressions ?? 0; t.saves += r.saves ?? 0; t.clicks += r.outbound_clicks ?? 0; }
  return t;
}

/** One line per key with visits to the blog per pin, best first. Keys with fewer than `min` measured pins are left out as noise. */
export function groupBy<T extends Stats>(rows: T[], key: (r: T) => string | null, min = 2): Group[] {
  const m = new Map<string, T[]>();
  for (const r of rows.filter(has)) { const k = key(r); if (k) m.set(k, [...(m.get(k) ?? []), r]); }
  return [...m].map(([label, rs]) => {
    const t = totals(rs);
    return { label, pins: t.pins, impressions: t.impressions, saves: t.saves, clicks: t.clicks, perPin: Math.round((t.clicks / t.pins) * 10) / 10 };
  }).filter((g) => g.pins >= min).sort((a, b) => b.perPin - a.perPin || b.pins - a.pins);
}
