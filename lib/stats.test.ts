import { test } from "node:test";
import assert from "node:assert/strict";
import { summarize, type StatPin } from "./stats.ts";

const now = Date.parse("2026-03-01T12:00:00Z");
const pin = (publishedAt: string, slot: string, clicks: number[]): StatPin => ({
  publishedAt, group: { slot },
  days: clicks.map((c, i) => ({ day: new Date(Date.parse(publishedAt.slice(0, 10)) + i * 86_400_000).toISOString().slice(0, 10), impressions: 10, outbound_clicks: c, saves: 0 })),
});

test("averages the first 14 days per pin, best clicks first, skips pins too young to judge", () => {
  const rows = summarize([
    pin("2026-01-01T08:00:00Z", "08:00", [1, 1, ...Array(12).fill(0), 50]), // day 15 is outside the window
    pin("2026-01-05T08:00:00Z", "08:00", [3]),
    pin("2026-01-02T20:00:00Z", "20:00", [5]),
    pin("2026-02-25T20:00:00Z", "20:00", [99]), // 4 days old: not counted
  ], "slot", now);
  assert.deepEqual(rows.map((r) => [r.key, r.pins, r.clicks]), [["20:00", 1, 5], ["08:00", 2, 2.5]]);
  assert.equal(rows[1].impressions, (14 * 10 + 10) / 2);
  assert.equal(rows[0].ctr, 0.5);
});
