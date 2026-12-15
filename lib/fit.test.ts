import { test } from "node:test";
import assert from "node:assert/strict";
import { fitText, measure, wrapCount } from "./fit.ts";

const est = measure(undefined, 0.55);

test("wrapCount wraps on words", () => {
  assert.equal(wrapCount("Lisbon in 3 days", 20 * 0.55, est), 1);
  assert.equal(wrapCount("Lisbon in 3 days", 10 * 0.55, est), 2);
});

test("fitText shrinks long text and flags overflow", () => {
  assert.deepEqual(fitText("Lisbon in 3 days", 840, 300, 96, 40), { size: 96, fits: true });
  const long = fitText("The only Lisbon itinerary you will ever need for a first trip", 840, 300, 96, 40);
  assert.ok(long.fits && long.size < 96);
  assert.equal(fitText("word ".repeat(200), 840, 300, 96, 40).fits, false);
});

test("real glyph widths: narrow letters measure less than wide ones, capitals more", () => {
  const dm = measure("dm-sans/files/dm-sans-latin-700-normal.woff", 0.55);
  assert.ok(dm("iiii") < dm("MMMM"));
  assert.ok(measure("dm-sans/files/dm-sans-latin-700-normal.woff", 0.55, true)("porto") > dm("porto"));
  assert.ok(Math.abs(dm("é") - dm("e")) < 0.01); // accented letters are in the table
});

test("fitText sets wide fonts smaller", () => {
  const t = "Save this for later in Porto";
  const wide = measure("archivo-black/files/archivo-black-latin-400-normal.woff", 0.68);
  const narrow = measure("bebas-neue/files/bebas-neue-latin-400-normal.woff", 0.4);
  assert.ok(fitText(t, 720, 150, 140, 30, wide).size < fitText(t, 720, 150, 140, 30, narrow).size);
});
