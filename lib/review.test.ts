import { test } from "node:test";
import assert from "node:assert/strict";
import { isSandbox, reviewChecks } from "./review.ts";

const ready = { apiBase: "https://api-sandbox.pinterest.com/v5", appUrl: "https://boardcast.example.com", appId: true, appSecret: true, envToken: false, username: "me", boards: 2, published: 1 };

test("a ready app passes every check", () => {
  assert.deepEqual(reviewChecks(ready).filter((c) => !c.ok), []);
  assert.equal(isSandbox(ready.apiBase), true);
  assert.equal(isSandbox("https://api.pinterest.com/v5"), false);
});

test("a pasted token fails the login check even when connected, and a trailing slash fails the address", () => {
  const failed = reviewChecks({ ...ready, envToken: true, appUrl: "https://boardcast.example.com/" }).filter((c) => !c.ok);
  assert.deepEqual(failed.map((c) => c.label), ["The app is live on its own https address", "Connected through Pinterest’s own login screen"]);
  assert.match(failed[1].fix, /PINTEREST_ACCESS_TOKEN/);
});
