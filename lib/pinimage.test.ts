import { test } from "node:test";
import assert from "node:assert/strict";
import { pinLink } from "./pinimage.ts";

test("pin links carry UTM tags named after the template, keeping the article's own", () => {
  assert.equal(pinLink("https://blog.com/porto/", "Two photos, label"),
    "https://blog.com/porto/?utm_source=pinterest&utm_medium=social&utm_campaign=boardcast&utm_content=two-photos-label");
  assert.equal(pinLink("https://blog.com/p?utm_source=x#top", null),
    "https://blog.com/p?utm_source=x&utm_medium=social&utm_campaign=boardcast&utm_content=custom#top");
});
