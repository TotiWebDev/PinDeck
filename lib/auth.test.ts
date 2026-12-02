import { test } from "node:test";
import assert from "node:assert/strict";
import { isValidSession, sessionToken } from "./auth.ts";

test("only the current token is a valid session", async () => {
  process.env.SESSION_SECRET = "s"; process.env.APP_PASSWORD = "p1";
  const good = await sessionToken();
  assert.equal(await isValidSession(good), true);
  assert.equal(await isValidSession(undefined), false);
  assert.equal(await isValidSession(good.slice(0, -1) + (good.endsWith("A") ? "B" : "A")), false);
  process.env.APP_PASSWORD = "p2"; // password change logs old cookies out
  assert.equal(await isValidSession(good), false);
});
