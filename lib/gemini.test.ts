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

test("Gemini reads the title, meta description and only the first 500 words", async () => {
  const { postBrief } = await import("./gemini.ts");
  const text = Array.from({ length: 800 }, (_, i) => `w${i}`).join(" ");
  const brief = postBrief({ title: "Kandy", url: "https://b.example/kandy", categories: ["Sri Lanka"], excerpt: "Temples and tea.", content_text: text });
  assert.match(brief, /Meta description: Temples and tea\./);
  assert.match(brief, /first 500 words of 800/);
  assert.ok(brief.includes("w499") && !brief.includes("w500"));
  assert.doesNotMatch(postBrief({ title: "T", url: "u", categories: [], excerpt: "", content_text: "short" }), /Meta description|Section headings/);
  assert.match(postBrief({ title: "T", url: "u", categories: [], excerpt: "", content_text: "x", headings: ["Day 1", "  Where to eat"] }), /Section headings[^\n]*\n- Day 1\n  - Where to eat/);
});
