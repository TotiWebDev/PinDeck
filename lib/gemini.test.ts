import { test } from "node:test";
import assert from "node:assert/strict";
import { thinkingFor } from "./gemini.ts";

test("pin copy asks Gemini 3 for low thinking and 2.5 Flash for none; other models keep their default", () => {
  assert.deepEqual(thinkingFor("gemini-3.5-flash-lite"), { thinkingLevel: "LOW" });
  assert.deepEqual(thinkingFor("gemini-3-pro-preview"), { thinkingLevel: "LOW" });
  assert.deepEqual(thinkingFor("gemini-2.5-flash-lite"), { thinkingBudget: 0 });
  assert.equal(thinkingFor("gemini-2.5-pro"), undefined);
  assert.equal(thinkingFor("gemini-2.0-flash"), undefined);
});
