// Seasonal lead time: when a post's season peaks, and whether it is time to pin it.
// Pinterest searches for a season build 45-60 days before it, so pins should go out ahead of the peak.

const MONTHS = ["january", "february", "march", "april", "may", "june", "july", "august", "september", "october", "november", "december"];
export const MONTH_SHORT = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

// Word-bounded so "hot springs" is not spring and "fallen" is not fall. Order does not matter: all matches are merged.
const RULES: [RegExp, number[]][] = [
  [/\b(cherry blossoms?|sakura|hanami|plum blossoms?)\b/, [3, 4]],
  [/\b(autumn|fall foliage|fall colou?rs?|koyo|momiji|autumn leaves)\b/, [10, 11]],
  [/\b(christmas|xmas|advent|festive)\b/, [11, 12]],
  [/\b(new year'?s?|hatsumode|nye)\b/, [12, 1]],
  [/\b(winter|ski(ing)?|snow festival|snow monkeys?)\b/, [12, 1, 2]],
  // Spring only in a season phrase: "hot spring" and "secret spring" are places, not seasons
  [/\b(springtime|(in|this|late|early) spring|spring (in|break|holidays?|trips?|travel|itinerary))\b/, [3, 4, 5]],
  // Not "beach": tropical beaches peak in each country's dry season, not the European summer
  [/\bsummer\b/, [6, 7, 8]],
  [/\b(halloween)\b/, [10]],
  [/\b(oktoberfest)\b/, [9, 10]],
  [/\b(easter)\b/, [3, 4]],
  [/\b(valentine'?s?)\b/, [2]],
  [/\b(carnival|carnaval)\b/, [2]],
  [/\b(golden week)\b/, [4, 5]],
  [/\b(fireworks festival|hanabi)\b/, [7, 8]],
];

/** Months (1-12) a post peaks, guessed from its title and categories. Body text is too noisy to use. */
export function guessMonths(title: string, categories: string[] = []): number[] {
  const text = ` ${[title, ...categories].join(" ").toLowerCase().replace(/[’]/g, "'")} `;
  const out = new Set<number>();
  for (const [re, ms] of RULES) if (re.test(text)) ms.forEach((m) => out.add(m));
  // "in October", "October in Kyoto": a month named in the title
  MONTHS.forEach((m, i) => { if (m !== "may" && new RegExp(`\\b${m}\\b`).test(text)) out.add(i + 1); });
  return [...out].sort((a, b) => a - b);
}

/** The post's months: its own setting when set (empty = not seasonal), otherwise the guess. */
export const peakMonths = (p: { title: string; categories?: string[]; peak_months?: number[] | null }) =>
  p.peak_months ?? guessMonths(p.title, p.categories);

/** "Oct–Nov", "Dec–Feb", "Mar, Jul". Runs of consecutive months (wrapping the year) are joined with a dash. */
export function monthsLabel(months: number[]): string {
  return runs(months).map((r) => (r.length === 1 ? MONTH_SHORT[r[0] - 1] : `${MONTH_SHORT[r[0] - 1]}–${MONTH_SHORT[r[r.length - 1] - 1]}`)).join(", ");
}

function runs(months: number[]): number[][] {
  const set = new Set(months);
  if (set.size === 12) return [[1, 12]];
  // A run starts at a month whose previous month is not in the set
  return [...set].sort((a, b) => a - b).filter((m) => !set.has(m === 1 ? 12 : m - 1)).map((start) => {
    const r = [start];
    for (let m = start % 12 + 1; set.has(m); m = m % 12 + 1) r.push(m);
    return r;
  });
}

export const LEAD_DAYS = 75; // flag a post this many days before its peak starts

export type Lead = { phase: "soon" | "now"; start: string; days: number; label: string };

/**
 * Where today ('YYYY-MM-DD') sits against the post's peak: "soon" in the LEAD_DAYS before a peak starts,
 * "now" during the peak months, null otherwise. `days` counts to the peak's first day (0 while in season).
 */
export function lead(months: number[], today: string): Lead | null {
  if (!months.length) return null;
  const [y, m] = today.split("-").map(Number);
  const label = monthsLabel(months);
  if (months.includes(m)) return { phase: "now", start: today, days: 0, label };
  const starts = runs(months).flatMap((r) => [y, y + 1].map((yy) => `${yy}-${String(r[0]).padStart(2, "0")}-01`));
  const next = starts.filter((s) => s > today).sort()[0];
  const days = Math.round((Date.parse(next) - Date.parse(today)) / 86_400_000);
  return days <= LEAD_DAYS ? { phase: "soon", start: next, days, label } : null;
}

type SeasonPost = { title: string; categories?: string[]; peak_months?: number[] | null; pins: { schedules: { status: string; publish_at: string }[] }[] };

/** Pins working for the post's season: scheduled, or published in the last 60 days. */
export function pinsOut(p: SeasonPost, today: string): number {
  const since = new Date(Date.parse(today) - 60 * 86_400_000).toISOString();
  return p.pins.flatMap((x) => x.schedules).filter((x) => x.status === "scheduled" || x.status === "publishing" || (x.status === "published" && x.publish_at >= since)).length;
}

/** Posts heading into (or in) their season with fewer than `want` pins working: soonest peak first, in-season ones after. */
export function seasonQueue<T extends SeasonPost>(posts: T[], today: string, want: number) {
  return posts.map((p) => ({ post: p, lead: lead(peakMonths(p), today), out: pinsOut(p, today) }))
    .filter((x): x is { post: T; lead: Lead; out: number } => !!x.lead && x.out < want)
    .sort((a, b) => (a.lead.phase === b.lead.phase ? a.lead.days - b.lead.days : a.lead.phase === "soon" ? -1 : 1));
}
