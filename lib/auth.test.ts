import { test } from "node:test";
import assert from "node:assert/strict";
import { checkLogin, isValidSession, sessionToken } from "./auth.ts";

test("login needs the right username (any case) and password", () => {
  process.env.APP_USERNAME = "Me@Example.com"; process.env.APP_PASSWORD = "p1";
  assert.equal(checkLogin(" me@example.COM ", "p1"), true);
  assert.equal(checkLogin("me@example.com", "P1"), false);
  assert.equal(checkLogin("other@example.com", "p1"), false);
  process.env.APP_USERNAME = "";
  assert.equal(checkLogin("", "p1"), false); // unset username never lets anyone in
});

test("only the current token is a valid session", async () => {
  process.env.SESSION_SECRET = "s"; process.env.APP_USERNAME = "me"; process.env.APP_PASSWORD = "p1";
  const good = await sessionToken();
  assert.equal(await isValidSession(good), true);
  assert.equal(await isValidSession(undefined), false);
  assert.equal(await isValidSession(good.slice(0, -1) + (good.endsWith("A") ? "B" : "A")), false);
  process.env.APP_PASSWORD = "p2"; // password change logs old cookies out
  assert.equal(await isValidSession(good), false);
  process.env.APP_PASSWORD = "p1"; process.env.APP_USERNAME = "you"; // so does a username change
  assert.equal(await isValidSession(good), false);
});
