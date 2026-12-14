import { test } from "node:test";
import assert from "node:assert/strict";
import { plan } from "./distribute.ts";
import { zonedToUtc, localDate } from "./time.ts";

const tz = "Europe/Lisbon";
const base = {
  tz, slots: ["08:00", "12:30", "20:30"], dailyCap: 3, minGapDays: 3,
  from: new Date("2026-12-01T10:00:00Z"),
  boards: ["a", "b", "c", "d"].map((id) => ({ id, dailyCap: 1 })),
};
const pins = [1, 2, 3, 4].map((n) => ({ id: "p" + n, postId: "post1" }));

test("zonedToUtc handles winter and summer offsets", () => {
  assert.equal(zonedToUtc("2026-12-03", "08:00", tz).toISOString(), "2026-12-03T08:00:00.000Z");
  assert.equal(zonedToUtc("2026-07-03", "08:00", tz).toISOString(), "2026-07-03T07:00:00.000Z");
  assert.equal(zonedToUtc("2026-12-03", "08:00", "America/New_York").toISOString(), "2026-12-03T13:00:00.000Z");
});

test("one post spreads to distinct boards, minGapDays apart, first slot after now", () => {
  const out = plan({ ...base, pins, existing: [] });
  assert.equal(out.length, 4);
  assert.deepEqual(out.map((p) => p.boardId), ["a", "b", "c", "d"]);
  assert.deepEqual(out.map((p) => localDate(p.at, tz)), ["2026-12-01", "2026-12-04", "2026-12-07", "2026-12-10"]);
  assert.equal(out[0].at.toISOString(), "2026-12-01T12:30:00.000Z"); // 08:00 already passed
});

test("never reuses a board that already has the post", () => {
  const existing = [{ boardId: "a", postId: "post1", at: new Date("2026-11-01T08:00:00Z") }];
  const out = plan({ ...base, pins, existing });
  assert.deepEqual(out.map((p) => p.boardId), ["b", "c", "d"]); // 4th pin has no board left
});

test("respects daily cap and taken slots", () => {
  const existing = ["08:00", "12:30", "20:30"].map((t, i) => ({ boardId: "x" + i, postId: "other", at: zonedToUtc("2026-12-02", t, tz) }));
  const out = plan({ ...base, from: new Date("2026-12-01T21:00:00Z"), pins: pins.slice(0, 1), existing });
  assert.equal(localDate(out[0].at, tz), "2026-12-03"); // 2 Dec is full
});

test("firstAt places the first pin exactly, the rest after it", () => {
  const firstAt = new Date("2026-12-05T09:15:00Z");
  const out = plan({ ...base, pins: pins.slice(0, 2), existing: [], firstAt });
  assert.equal(out[0].at.toISOString(), firstAt.toISOString());
  assert.equal(localDate(out[1].at, tz), "2026-12-08");
});

test("skips boards with a daily cap of 0", () => {
  const out = plan({ ...base, boards: [{ id: "off", dailyCap: 0 }, { id: "on", dailyCap: 1 }], pins: pins.slice(0, 1), existing: [] });
  assert.deepEqual(out.map((p) => p.boardId), ["on"]);
});

test("with boardRepeatDays, a full set of boards is reused, oldest first, after the gap", () => {
  const existing = [
    { boardId: "a", postId: "post1", at: new Date("2026-11-20T08:00:00Z") },
    { boardId: "b", postId: "post1", at: new Date("2026-11-10T08:00:00Z") },
  ];
  const two = base.boards.slice(0, 2);
  assert.equal(plan({ ...base, boards: two, pins: pins.slice(0, 1), existing }).length, 0); // off by default
  const out = plan({ ...base, boards: two, pins: pins.slice(0, 2), existing, boardRepeatDays: 30 });
  assert.deepEqual(out.map((p) => p.boardId), ["b", "a"]);
  assert.deepEqual(out.map((p) => localDate(p.at, tz)), ["2026-12-10", "2026-12-20"]);
});

test("a set time overrides board repeats, gaps and caps for the first pin", () => {
  const existing = [{ boardId: "a", postId: "post1", at: new Date("2026-12-05T08:00:00Z") }];
  const firstAt = new Date("2026-12-05T20:30:00Z");
  const out = plan({ ...base, boards: [{ id: "a", dailyCap: 1 }], pins: pins.slice(0, 1), existing, firstAt });
  assert.deepEqual(out, [{ pinId: "p1", boardId: "a", at: firstAt }]);
});
