import { test } from "node:test";
import assert from "node:assert/strict";

// Two runs at once (cron + "Publish now") both see the same due row: only the one that claims it may post the pin.
// Supabase and Pinterest are faked at fetch, before the app's modules load (the db client keeps the fetch it finds).
test("two overlapping publish runs post a due pin once", async () => {
  const row = { id: "s1", pin_id: "p1", board_id: "b1", status: "scheduled", attempts: 0, publish_at: "2026-01-01T00:00:00Z" };
  let claims = 0, posted = 0;
  const json = (body: unknown) => new Response(JSON.stringify(body), { headers: { "content-type": "application/json" } });
  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    await new Promise((r) => setImmediate(r)); // let the two runs interleave like real network calls
    const url = new URL(String(input)), q = url.searchParams, method = init?.method ?? "GET";
    if (url.hostname === "api.pinterest.com") { posted++; return json({ id: "pin-on-pinterest" }); }
    if (url.hostname === "blog.example") return new Response("<html></html>");
    const table = url.pathname.split("/").pop();
    if (table === "schedules" && method === "GET") return json(row.status === "scheduled" ? [row] : []);
    if (table === "schedules" && method === "PATCH") {
      const patch = JSON.parse(String(init?.body));
      if (q.get("status") === "eq.publishing") return json([]); // sweep of interrupted runs: none
      if (q.get("status") === "eq.scheduled") { // the claim
        claims++;
        if (row.status !== "scheduled") return json([]);
        Object.assign(row, patch); return json([{ id: row.id }]);
      }
      Object.assign(row, patch); return json([]);
    }
    if (table === "pins") return json({ id: "p1", title: "T", description: "D", alt_text: "A", updated_at: "2026-01-01T00:00:00Z", posts: { url: "https://blog.example/post" } });
    if (table === "boards") return json({ pinterest_id: "123" });
    throw new Error(`unexpected request ${method} ${url}`);
  }) as typeof fetch;
  process.env.SUPABASE_URL = "https://db.test";
  process.env.PINTEREST_ACCESS_TOKEN = "test-token";
  delete process.env.PINTEREST_API_BASE;

  const { publishDue } = await import("./pipeline.ts");
  const [a, b] = await Promise.all([publishDue(), publishDue()]);

  assert.equal(claims, 2, "both runs tried to claim the row");
  assert.equal(posted, 1, "the pin went to Pinterest once");
  assert.equal(a.ok + b.ok, 1);
  assert.equal(row.status, "published");
  assert.notEqual(row.publish_at, "2026-01-01T00:00:00Z", "claiming sets publish_at to now, so the interrupted sweep counts from the claim");
});
