import { test } from "node:test";
import assert from "node:assert/strict";
import { nextAttempt } from "./retry.ts";

test("retries twice, 15 then 30 minutes later, then fails", () => {
  const now = new Date("2026-01-01T10:00:00Z");
  assert.deepEqual(nextAttempt(0, now), { status: "scheduled", attempts: 1, publish_at: "2026-01-01T10:15:00.000Z" });
  assert.deepEqual(nextAttempt(1, now), { status: "scheduled", attempts: 2, publish_at: "2026-01-01T10:30:00.000Z" });
  assert.deepEqual(nextAttempt(2, now), { status: "failed", attempts: 3 });
});
