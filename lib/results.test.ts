import { test } from "node:test";
import assert from "node:assert/strict";
import { groupBy, totals } from "./results.ts";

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
