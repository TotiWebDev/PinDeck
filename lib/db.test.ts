import { test } from "node:test";
import assert from "node:assert/strict";
import { allRows } from "./db.ts";

test("allRows reads past Supabase's 1,000-row cap, a page at a time, and stops on a short page or an error", async () => {
  const table = Array.from({ length: 2500 }, (_, i) => i);
  const asked: [number, number][] = [];
  const r = await allRows(async (from, to) => { asked.push([from, to]); return { data: table.slice(from, to + 1), error: null }; });
  assert.equal(r.data.length, 2500);
  assert.deepEqual(asked, [[0, 999], [1000, 1999], [2000, 2999]]);
  const exact = await allRows(async (from, to) => ({ data: table.slice(0, 1000).slice(from, to + 1), error: null }));
  assert.equal(exact.data.length, 1000); // a full page, then an empty one
  const failed = await allRows(async () => ({ data: null, error: { message: "boom" } }));
  assert.equal(failed.error?.message, "boom");
});
