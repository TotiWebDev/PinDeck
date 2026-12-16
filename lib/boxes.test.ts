import { test } from "node:test";
import assert from "node:assert/strict";
import { cleanBoxes } from "./boxes.ts";

test("cleanBoxes keeps valid boxes and drops what could break the renderer", () => {
  const out = cleanBoxes([
    { kind: "headline", x: 10, y: 20, w: 300, h: 100, size: 9999, color: "#c07f86", font: "poppins", align: "center", upper: true },
    { kind: "panel", x: 0, y: 0, w: 100, h: 100, fill: "rgba(255,255,255,0.7)", shadow: "16px 16px 0 #1f4d4a" },
    { kind: "panel", x: 0, y: 0, w: 100, h: 100, fill: "red;background:url(x)", shadow: "url(javascript:x)" },
    { kind: "image", x: 0, y: 0, w: 100, h: 100, src: "https://blog.com/a.webp" },
    { kind: "image", x: 0, y: 0, w: 100, h: 100, src: "http://169.254.169.254/" },
    { kind: "script", x: 0, y: 0, w: 1, h: 1 }, { kind: "url", x: "a", y: 0, w: 1, h: 1 },
  ], ["https://blog.com/a.webp"]);
  assert.equal(out.length, 5);
  assert.deepEqual(out[0], { kind: "headline", x: 10, y: 20, w: 300, h: 100, size: 400, color: "#c07f86", align: "center", font: "poppins", upper: true });
  assert.equal(out[1].fill, "rgba(255,255,255,0.7)");
  assert.equal(out[2].fill, undefined); assert.equal(out[2].shadow, undefined);
  assert.equal(out[3].src, "https://blog.com/a.webp"); assert.equal(out[4].src, undefined);
  assert.throws(() => cleanBoxes({}));
});

test("cleanBoxes keeps a focal point only in the x% y% form", () => {
  const [a, b] = cleanBoxes([{ kind: "image", x: 0, y: 0, w: 9, h: 9, pos: "30% 100%" }, { kind: "image", x: 0, y: 0, w: 9, h: 9, pos: "1px;x" }]);
  assert.equal(a.pos, "30% 100%"); assert.equal(b.pos, undefined);
});

test("cleanBoxes keeps fixed words only on text boxes, and a bounded outline", () => {
  const [a, b] = cleanBoxes([
    { kind: "text", x: 0, y: 0, w: 9, h: 9, text: "Remote\n  Work Guide", stroke: 99, strokeColor: "#2b2b2b", font: "bubble" },
    { kind: "headline", x: 0, y: 0, w: 9, h: 9, text: "ignored", strokeColor: "url(x)" },
  ]);
  assert.equal(a.text, "Remote Work Guide"); assert.equal(a.stroke, 30); assert.equal(a.strokeColor, "#2b2b2b"); assert.equal(a.font, "bubble");
  assert.equal(b.text, undefined); assert.equal(b.strokeColor, undefined);
});
