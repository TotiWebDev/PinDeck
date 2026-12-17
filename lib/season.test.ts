import { test } from "node:test";
import assert from "node:assert/strict";
import { guessMonths, lead, monthsLabel, peakMonths, seasonQueue } from "./season.ts";

test("guesses months from title and categories", () => {
  assert.deepEqual(guessMonths("Kyoto in autumn: 9 temples worth the early start"), [10, 11]);
  assert.deepEqual(guessMonths("Where to see cherry blossoms in Tokyo"), [3, 4]);
  assert.deepEqual(guessMonths("Christmas markets in Vienna"), [11, 12]);
  assert.deepEqual(guessMonths("Lisbon in October"), [10]);
  assert.deepEqual(guessMonths("Two days in Porto on a budget"), []);
});

test("does not misread look-alike words", () => {
  assert.deepEqual(guessMonths("The best hot springs near Tokyo"), []);
  assert.deepEqual(guessMonths("Sai Ngam Hot Spring Pai: The Secret Spring Locals Actually Use"), []);
  assert.deepEqual(guessMonths("Best Beaches in Mirissa: 7 Secret Spots We Explored Firsthand"), []);
  assert.deepEqual(guessMonths("Amsterdam in spring: tulips without the crowds"), [3, 4, 5]);
  assert.deepEqual(guessMonths("Onsen etiquette: what you may and may not do"), []);
  assert.deepEqual(guessMonths("Fallen Angels bar, Lisbon"), []);
});

test("a post's own setting wins; empty means not seasonal", () => {
  assert.deepEqual(peakMonths({ title: "Kyoto in autumn", peak_months: [4] }), [4]);
  assert.deepEqual(peakMonths({ title: "Kyoto in autumn", peak_months: [] }), []);
  assert.deepEqual(peakMonths({ title: "Kyoto in autumn", peak_months: null }), [10, 11]);
});

test("labels runs of months, wrapping the year", () => {
  assert.equal(monthsLabel([10, 11]), "Oct–Nov");
  assert.equal(monthsLabel([1, 2, 12]), "Dec–Feb");
  assert.equal(monthsLabel([3, 7]), "Mar, Jul");
});

test("lead: soon before the peak, now during it, nothing otherwise", () => {
  assert.deepEqual(lead([10, 11], "2026-08-20"), { phase: "soon", start: "2026-10-01", days: 42, label: "Oct–Nov" });
  assert.equal(lead([10, 11], "2026-10-15")?.phase, "now");
  assert.equal(lead([10, 11], "2026-05-01"), null);
  // A peak across the new year counts from its December start
  assert.deepEqual(lead([12, 1, 2], "2026-11-01"), { phase: "soon", start: "2026-12-01", days: 30, label: "Dec–Feb" });
  // Spring, seen from December: next year's March
  assert.equal(lead([3, 4], "2026-12-30")?.start, "2027-03-01");
  assert.equal(lead([], "2026-12-30"), null);
});

test("season queue: posts short of pins before their peak, soonest first", () => {
  const sch = (status: string, publish_at: string) => ({ status, publish_at });
  const posts = [
    { title: "Christmas markets in Vienna", pins: [] },
    { title: "Kyoto in autumn", pins: [] },
    { title: "Winter in Hokkaido", pins: [{ schedules: [sch("scheduled", "2026-11-20T08:00:00Z"), sch("scheduled", "2026-11-21T08:00:00Z")] }] },
    { title: "Porto on a budget", pins: [] },
    { title: "Lisbon in November", pins: [{ schedules: [sch("published", "2026-06-01T08:00:00Z")] }] }, // published too long ago to count
  ];
  const q = seasonQueue(posts, "2026-10-10", 2);
  assert.deepEqual(q.map((x) => [x.post.title, x.lead.phase, x.lead.days, x.out]), [
    ["Christmas markets in Vienna", "soon", 22, 0], // ties keep the posts' order
    ["Lisbon in November", "soon", 22, 0],
    ["Kyoto in autumn", "now", 0, 0],
  ]);
});
