import { test } from "node:test";
import assert from "node:assert/strict";
import { bestTimes, groupBy, halfHour, totals, winners } from "./results.ts";

const rows = [
  { board: "Japan", impressions: 1000, saves: 10, outbound_clicks: 30 },
  { board: "Japan", impressions: 500, saves: 4, outbound_clicks: 10 },
  { board: "Portugal", impressions: 800, saves: 2, outbound_clicks: 6 },
  { board: "Portugal", impressions: 200, saves: 0, outbound_clicks: 0 },
  { board: "Lisbon", impressions: 900, saves: 9, outbound_clicks: 50 }, // one pin: too few to judge
  { board: "Japan", impressions: null, saves: null, outbound_clicks: null }, // not fetched yet
];

test("totals count only pins with figures", () => {
  assert.deepEqual(totals(rows), { pins: 5, impressions: 3400, saves: 25, clicks: 96 });
});

test("groups by visits per pin, best first, dropping thin groups", () => {
  const g = groupBy(rows, (r) => r.board);
  assert.deepEqual(g.map((x) => [x.label, x.pins, x.clicks, x.perPin]), [["Japan", 2, 40, 20], ["Portugal", 2, 6, 3]]);
  assert.equal(groupBy(rows, (r) => r.board, 1)[0].label, "Lisbon");
});

test("half hours: slots and manual times share a label", () => {
  assert.deepEqual(["08:00", "08:14", "12:30", "12:59"].map(halfHour), ["08:00", "08:00", "12:30", "12:30"]);
});

test("best times: only once more times than slots have enough pins", () => {
  const g = (label: string, pins: number, perPin: number) => ({ label, pins, perPin, impressions: 0, saves: 0, clicks: perPin * pins });
  const byTime = [g("20:30", 4, 9), g("08:00", 5, 7), g("12:30", 3, 5), g("17:00", 2, 30)]; // 17:00 has too few pins
  assert.deepEqual(bestTimes(byTime, 2), ["08:00", "20:30"]);
  assert.deepEqual(bestTimes(byTime, 3), []); // only 3 times qualify: nothing to choose between
});

test("winners: visits summed per pin, already-rescheduled and zero-visit pins left out", () => {
  const r = (pin_id: string, outbound_clicks: number | null) => ({ pin_id, outbound_clicks, impressions: 0, saves: 0 });
  const w = winners([r("a", 5), r("a", 7), r("b", 20), r("c", 30), r("d", 0), r("e", null)], new Set(["c"]));
  assert.deepEqual(w.map((x) => [x.row.pin_id, x.clicks, x.boards]), [["b", 20, 1], ["a", 12, 2]]);
});
