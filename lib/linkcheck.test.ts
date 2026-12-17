import { test } from "node:test";
import assert from "node:assert/strict";
import { brokenStatus, checkLink } from "./linkcheck.ts";

test("missing pages and server errors count as broken; bot blocks do not", () => {
  for (const s of [404, 410, 500, 502]) assert.equal(brokenStatus(s), true, String(s));
  for (const s of [200, 301, 403, 429]) assert.equal(brokenStatus(s), false, String(s));
});

test("checkLink holds a dead link and passes a live one", async () => {
  const real = globalThis.fetch;
  try {
    globalThis.fetch = (async (u: RequestInfo | URL) => new Response("x", { status: String(u).includes("gone") ? 404 : 200 })) as typeof fetch;
    await checkLink("https://blog.example/live");
    await assert.rejects(checkLink("https://blog.example/gone"), /answered 404 \(page not found\)/);
    globalThis.fetch = (async () => { throw new TypeError("fetch failed"); }) as typeof fetch;
    await assert.rejects(checkLink("https://blog.example/x"), /didn’t load/);
  } finally { globalThis.fetch = real; }
});
