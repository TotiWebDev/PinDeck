import { test } from "node:test";
import assert from "node:assert/strict";
import { checkUrl, imagesFrom, parsePage } from "./extract.ts";

const HTML = `<html><head><title>Ignored &amp; title</title>
<meta property="og:title" content="48 hours in Porto">
<meta name="description" content="Two days of tiles &amp; port wine.">
<meta property="og:image" content="/wp-content/uploads/porto-hero.jpg">
</head><body><header><img src="/logo.png"></header>
<article><h1>48 hours in Porto</h1><p>Start at the Ribeira.</p><h2>Day 1: <em>Ribeira</em> &amp; Gaia</h2><h3>Where to eat</h3><h2>Day 2</h2>
<img src="/wp-content/uploads/ribeira-300x200.jpg" srcset="/wp-content/uploads/ribeira-300x200.jpg 300w, /wp-content/uploads/ribeira.jpg 1200w">
<img src="/wp-content/uploads/ribeira.jpg">
<img data-src="https://cdn.example.com/tram.webp" src="data:image/gif;base64,R0">
<img src="/emoji/smile.png" width="16" height="16">
<img src="/icon.svg"></article><footer>© blog</footer></body></html>`;

test("parsePage reads title, description, text and the article's photos", () => {
  const p = parsePage(HTML, "https://blog.example.com/porto/");
  assert.equal(p.title, "48 hours in Porto");
  assert.equal(p.excerpt, "Two days of tiles & port wine.");
  assert.match(p.content_text, /Start at the Ribeira/);
  assert.doesNotMatch(p.content_text, /© blog/);
  assert.deepEqual(p.images, [
    "https://blog.example.com/wp-content/uploads/porto-hero.jpg",
    "https://blog.example.com/wp-content/uploads/ribeira.jpg",
    "https://cdn.example.com/tram.webp",
  ]);
  assert.equal(p.image_url, p.images[0]);
  assert.deepEqual(p.headings, ["Day 1: Ribeira & Gaia", "  Where to eat", "Day 2"]);
});

test("checkUrl refuses private and non-web addresses", () => {
  assert.equal(checkUrl("https://blog.example.com/a").hostname, "blog.example.com");
  for (const bad of ["ftp://x.com", "http://localhost:3000", "http://127.0.0.1", "http://10.0.0.2/", "http://[::1]/", "nonsense"]) {
    assert.throws(() => checkUrl(bad));
  }
});

test("imagesFrom reads any lazy-load attribute, not only data-src", () => {
  const html = `<img width="1024" height="576" data-dth-src="/a.webp" data-dth-srcset="/a-768x432.webp 768w, /a.webp 1024w">
    <img data-lazy-src="/b.jpg"><img src="data:image/svg+xml,x" data-src="/c.jpg">`;
  assert.deepEqual(imagesFrom(html, "https://x.com/post/"), ["https://x.com/a.webp", "https://x.com/b.jpg", "https://x.com/c.jpg"]);
});
