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

/** "HH:MM" rounded down to the half hour, so pins sent at a slot (or a minute after) share its label. */
export const halfHour = (hm: string) => `${hm.slice(0, 2)}:${Number(hm.slice(3, 5)) < 30 ? "00" : "30"}`;

/**
 * The `count` posting times with the most visits per pin, in day order. Only times with at least `min` measured pins count,
 * and nothing is suggested until more such times exist than the person posts at: otherwise it would only reorder their own slots.
 */
export function bestTimes(byTime: Group[], count: number, min = 3): string[] {
  const ok = byTime.filter((g) => g.pins >= min);
  return ok.length > count ? ok.slice(0, count).map((g) => g.label).sort() : [];
}

/** Pins worth sending again: most visits across all their boards first, leaving out pins already scheduled again. */
export function winners<T extends Stats & { pin_id: string }>(rows: T[], upcoming: Set<string>, n = 5) {
  const by = new Map<string, { row: T; clicks: number; boards: number }>();
  for (const r of rows) {
    if (upcoming.has(r.pin_id) || r.outbound_clicks === null) continue;
    const w = by.get(r.pin_id);
    by.set(r.pin_id, { row: w?.row ?? r, clicks: (w?.clicks ?? 0) + r.outbound_clicks, boards: (w?.boards ?? 0) + 1 });
  }
  return [...by.values()].filter((w) => w.clicks > 0).sort((a, b) => b.clicks - a.clicks).slice(0, n);
}
