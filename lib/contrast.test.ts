import { test } from "node:test";
import assert from "node:assert/strict";
import { over, parse, ratio } from "./contrast.ts";

test("parses hex and rgba", () => {
  assert.deepEqual(parse("#fff"), [255, 255, 255, 1]);
  assert.deepEqual(parse("rgba(0, 0, 0, 0.5)"), [0, 0, 0, 0.5]);
  assert.equal(parse("red"), null);
});

test("black on white is 21:1, white on raspberry passes, a half-black scrim on white is grey", () => {
  assert.equal(Math.round(ratio(parse("#000")!, parse("#fff")!)), 21);
  assert.ok(ratio(parse("#ffffff")!, parse("#b8336a")!) > 4.5);
  assert.deepEqual(over([0, 0, 0, 0.5], [255, 255, 255, 1]).map(Math.round), [128, 128, 128, 1]);
});
