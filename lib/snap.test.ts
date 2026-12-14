import { test } from "node:test";
import assert from "node:assert/strict";
import { snapMove, snapResize } from "./snap.ts";

test("a box near the centre snaps to it", () => {
  const r = snapMove({ x: 296, y: 100, w: 400, h: 200 }, [], 1000, 1500, 10);
  assert.equal(r.x, 300); assert.equal(r.gx, 500);
  assert.equal(r.y, 100); assert.equal(r.gy, undefined);
});

test("a box snaps to another box's edge", () => {
  const r = snapMove({ x: 0, y: 607, w: 1000, h: 100 }, [{ x: 0, y: 0, w: 1000, h: 600 }], 1000, 1500, 10);
  assert.equal(r.y, 600); assert.equal(r.gy, 600);
});

test("resizing from the west keeps the east edge and stops at 20", () => {
  const r = snapResize({ x: 100, y: 100, w: 200, h: 200 }, "w", 500, 0, [], 1000, 1500, 0);
  assert.deepEqual([r.x, r.w], [280, 20]);
  const s = snapResize({ x: 100, y: 100, w: 200, h: 200 }, "se", 195, 0, [], 1000, 1500, 10);
  assert.equal(s.w, 400); assert.equal(s.gx, 500);
});
