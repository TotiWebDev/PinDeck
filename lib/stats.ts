import { db, must } from "./db.ts";
import { pinAnalytics } from "./pinterest.ts";

/** Pins are compared on their first WINDOW days, so an old pin never beats a new one just by being older. */
export const WINDOW = 14;
/** Below this many pins, a group's average is shown but flagged as too few to trust. */
export const MIN_PINS = 20;
const DAY = 86_400_000;
const isoDay = (ms: number) => new Date(ms).toISOString().slice(0, 10);

/**
 * Fetches analytics for up to `limit` published pins: each pin once a day until its first WINDOW days are in
 * (plus 3 for Pinterest's late data), and once for older pins still inside Pinterest's 90 days.
 */
export async function syncStats(limit = 20, now = Date.now()) {
  const fresh = new Date(now - (WINDOW + 3) * DAY).toISOString();
  const due = must(await db.from("schedules").select("id, pinterest_pin_id, published_at")
    .eq("status", "published").not("pinterest_pin_id", "is", null).gt("published_at", new Date(now - 88 * DAY).toISOString())
    .or(`stats_synced_at.is.null,and(published_at.gt.${fresh},stats_synced_at.lt.${new Date(now - 20 * 3_600_000).toISOString()})`)
    .order("stats_synced_at", { ascending: true, nullsFirst: true }).limit(limit)) as { id: string; pinterest_pin_id: string; published_at: string }[];
  let ok = 0;
  const errors: string[] = [];
  for (let i = 0; i < due.length; i += 5) {
    await Promise.all(due.slice(i, i + 5).map(async (s) => {
      const start = Date.parse(s.published_at);
      try {
        const days = await pinAnalytics(s.pinterest_pin_id, isoDay(start), isoDay(Math.min(now, start + WINDOW * DAY)));
        if (days.length) must(await db.from("pin_stats").upsert(days.map(({ date, ...m }) => ({ schedule_id: s.id, day: date, ...m }))));
        ok++;
      } catch (e) { errors.push(`${s.pinterest_pin_id}: ${e instanceof Error ? e.message : e}`); }
      // Failures wait a day too, so a deleted pin or a token without analytics access is not retried every 5 minutes
      await db.from("schedules").update({ stats_synced_at: new Date(now).toISOString() }).eq("id", s.id);
    }));
  }
  return { statsSynced: ok, statsErrors: errors.slice(0, 5) };
}

export type StatPin = { publishedAt: string; group: Record<string, string>; days: { day: string; impressions: number; outbound_clicks: number; saves: number }[] };
export type Row = { key: string; pins: number; impressions: number; clicks: number; saves: number; ctr: number };

/**
 * Per group (e.g. hour, weekday, board, template): average impressions, outbound clicks and saves per pin over each pin's
 * first WINDOW days, best clicks first. Only pins at least WINDOW + 2 days old count, so every pin is measured the same.
 */
export function summarize(pins: StatPin[], by: string, now = Date.now()): Row[] {
  const groups = new Map<string, { pins: number; impressions: number; clicks: number; saves: number }>();
  for (const p of pins) {
    const start = Date.parse(isoDay(Date.parse(p.publishedAt)));
    if (now - start < (WINDOW + 2) * DAY) continue;
    const end = isoDay(start + WINDOW * DAY);
    const g = groups.get(p.group[by]) ?? { pins: 0, impressions: 0, clicks: 0, saves: 0 };
    g.pins++;
    for (const d of p.days) if (d.day < end) { g.impressions += d.impressions; g.clicks += d.outbound_clicks; g.saves += d.saves; }
    groups.set(p.group[by], g);
  }
  return [...groups].map(([key, g]) => ({
    key, pins: g.pins, impressions: g.impressions / g.pins, clicks: g.clicks / g.pins, saves: g.saves / g.pins,
    ctr: g.impressions ? g.clicks / g.impressions : 0,
  })).sort((a, b) => b.clicks - a.clicks || b.impressions - a.impressions);
}
