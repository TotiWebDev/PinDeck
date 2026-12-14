import { test } from "node:test";
import assert from "node:assert/strict";
import { hashPassword, passwordOk, sessionToken, verifyPassword } from "./auth.ts";

test("passwords are hashed with a salt and only the right one verifies", async () => {
  const a = await hashPassword("correct horse"), b = await hashPassword("correct horse");
  assert.notEqual(a, b);
  assert.ok(!a.includes("correct"));
  assert.equal(await verifyPassword("correct horse", a), true);
  assert.equal(await verifyPassword("Correct horse", a), false);
  assert.equal(await verifyPassword("x", "plain-text"), false);
});

test("the Vercel login compares the plain password; an unknown email never passes", async () => {
  assert.equal(await passwordOk({ id: "env", email: "me", password_hash: "p1" }, "p1"), true);
  assert.equal(await passwordOk({ id: "env", email: "me", password_hash: "p1" }, "P1"), false);
  assert.equal(await passwordOk(undefined, "p1"), false);
});

test("a session ends when its login's email or password changes", async () => {
  process.env.SESSION_SECRET = "s";
  const me = { id: "a1", email: "me@x.com", password_hash: "h1" };
  const t = await sessionToken(me);
  assert.ok(t.startsWith("a1."));
  assert.equal(await sessionToken({ ...me }), t);
  assert.notEqual(await sessionToken({ ...me, password_hash: "h2" }), t);
  assert.notEqual(await sessionToken({ ...me, email: "you@x.com" }), t);
});
