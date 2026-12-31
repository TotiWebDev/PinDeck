import { test } from "node:test";
import assert from "node:assert/strict";
import { healthIssues, overdueBefore } from "./health.ts";
import { failureEmail } from "./alert.ts";
import type { Settings } from "./db.ts";

const now = new Date("2026-12-16T12:00:00Z");
const base = { pinterest_access_token: "t", pinterest_refresh_token: "r", pinterest_token_expires_at: "2026-12-17T00:00:00Z", pinterest_refresh_expires_at: "2027-12-01T00:00:00Z", wp_last_sync: "2026-12-16T11:55:00Z" } as unknown as Settings;
const opts = { now, envToken: false, wpUrl: true, overdue: 0, recentFailures: [], fmt: (iso: string) => iso.slice(0, 10) };
const texts = (s: Partial<Settings> & Record<string, unknown>, o = {}) => healthIssues({ ...base, ...s } as Settings, { ...opts, ...o }).map((i) => `${i.level}: ${i.text}`);

test("healthy: no issues", () => assert.deepEqual(texts({}), []));

test("not connected, and an ended or ending login", () => {
  assert.match(texts({ pinterest_access_token: null })[0], /^bad: Pinterest isn’t connected/);
  assert.match(texts({ pinterest_refresh_expires_at: "2026-12-20T00:00:00Z" })[0], /^warn: .*ends on 2026-12-20/);
  assert.match(texts({ pinterest_refresh_expires_at: "2026-12-01T00:00:00Z" })[0], /^bad: .*ended on 2026-12-01/);
  // without a refresh token the access token's own expiry counts
  assert.match(texts({ pinterest_refresh_token: null })[0], /^warn: .*ends on 2026-12-17/);
  assert.deepEqual(texts({ pinterest_access_token: null }, { envToken: true }), []);
});

test("refused, rate limited, overdue, job error, stale blog sync; bad before warn", () => {
  const t = texts({ last_tick_error: "boom", wp_last_sync: "2026-12-15T00:00:00Z", last_tick_at: "2026-12-16T10:00:00Z" },
    { overdue: 3, recentFailures: [{ error: "Pinterest 401 from api: Authentication failed" }, { error: "Pinterest 429 from api: Too many requests" }] });
  assert.equal(t.length, 5);
  assert.deepEqual(t.map((x) => x.split(":")[0]), ["bad", "bad", "bad", "warn", "warn"]);
  assert.ok(t.some((x) => x.includes("3 pins are overdue") && x.includes("last ran 2026-12-16")));
  assert.ok(t.some((x) => x.includes("“boom”")));
});

test("failure email lists each pin and links to failed pins", () => {
  const m = failureEmail([{ title: "Kyoto", board: "Japan", error: "Board not found" }, { title: "Nara", board: "Japan", error: "x" }], "https://app");
  assert.equal(m.subject, "2 pins could not be published");
  assert.match(m.text, /• Kyoto \(board: Japan\)\n  Board not found/);
  assert.match(m.text, /https:\/\/app\/history\?f=failed/);
});

test("overdue: due before the last run (2 min margin), or a day ago when the job stopped", () => {
  const now = Date.parse("2026-12-31T14:00:00Z");
  assert.equal(overdueBefore("2026-12-31T12:31:30Z", now), "2026-12-31T12:29:30.000Z"); // a pin at 12:30 that the 12:31 run left
  assert.equal(overdueBefore("2026-12-20T08:01:00Z", now), "2026-12-30T14:00:00.000Z"); // job dead for days: anything due over a day ago
  assert.equal(overdueBefore(null, now), "2026-12-30T14:00:00.000Z");
});
