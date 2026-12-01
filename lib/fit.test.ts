import { test } from "node:test";
import assert from "node:assert/strict";
import { fitText, wrapCount } from "./fit.ts";

test("wrapCount wraps on words", () => {
  assert.equal(wrapCount("Lisbon in 3 days", 20), 1);
  assert.equal(wrapCount("Lisbon in 3 days", 10), 2);
});

test("fitText shrinks long text and flags overflow", () => {
  assert.deepEqual(fitText("Lisbon in 3 days", 840, 300, 96, 40), { size: 96, fits: true });
  const long = fitText("The only Lisbon itinerary you will ever need for a first trip", 840, 300, 96, 40);
  assert.ok(long.fits && long.size < 96);
  assert.equal(fitText("word ".repeat(200), 840, 300, 96, 40).fits, false);
});
