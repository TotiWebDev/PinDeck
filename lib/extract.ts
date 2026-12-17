/** Reads an article page: its title, description, text and photos. Pure parsing (testable) plus one fetch. */

const ENTITIES: Record<string, string> = { "&amp;": "&", "&quot;": '"', "&#039;": "'", "&#39;": "'", "&#8217;": "’", "&#8216;": "‘", "&#8220;": "“", "&#8221;": "”", "&#8211;": "–", "&#8212;": "—", "&nbsp;": " ", "&lt;": "<", "&gt;": ">", "&#038;": "&", "&rsquo;": "’", "&lsquo;": "‘", "&ldquo;": "“", "&rdquo;": "”", "&ndash;": "–", "&mdash;": "—" };
export const stripHtml = (html: string) =>
  html.replace(/<(script|style|noscript|svg)[\s\S]*?<\/\1>/gi, " ").replace(/<[^>]+>/g, " ")
    .replace(/&[#\w]+;/g, (e) => ENTITIES[e] ?? " ").replace(/\s+/g, " ").trim();

const attr = (tag: string, name: string) => {
  const m = tag.match(new RegExp(`\\s${name}\\s*=\\s*(?:"([^"]*)"|'([^']*)'|([^\\s>]+))`, "i"));
  return m ? (m[1] ?? m[2] ?? m[3]).replace(/&amp;/g, "&") : undefined;
};

function meta(html: string, ...keys: string[]) {
  for (const key of keys) {
    for (const tag of html.match(/<meta\b[^>]*>/gi) ?? []) {
      if ((attr(tag, "property") ?? attr(tag, "name"))?.toLowerCase() === key) {
        const v = stripHtml(attr(tag, "content") ?? "");
        if (v) return v;
      }
    }
  }
  return "";
}

const JUNK = /(logo|icon|avatar|gravatar|emoji|sprite|pixel|badge|spinner|placeholder|blank\.gif|\bads?[/_-])/i;

/** Photos in the article, biggest srcset candidate first choice, resized copies and icons left out. */
export function imagesFrom(html: string, base: string, limit = 24): string[] {
  const out = new Map<string, string>();
  for (const tag of html.match(/<img\b[^>]*>/gi) ?? []) {
    const w = Number(attr(tag, "width")), h = Number(attr(tag, "height"));
    if ((w && w < 200) || (h && h < 150)) continue;
    // Lazy-loading themes keep the real file in data-src, data-lazy-src, data-dth-src… (and the matching srcset)
    const lazy = (name: string) => tag.match(new RegExp(`\\sdata-(?:[\\w-]*-)?${name}\\s*=\\s*(?:"([^"]*)"|'([^']*)')`, "i"))?.slice(1).find((x) => x !== undefined)?.replace(/&amp;/g, "&");
    const set = lazy("srcset") ?? attr(tag, "srcset");
    const best = set?.split(",").map((c) => c.trim().split(/\s+/)).sort((a, b) => parseInt(b[1] ?? "0") - parseInt(a[1] ?? "0"))[0]?.[0];
    const src = best || lazy("src") || attr(tag, "src");
    if (!src || src.startsWith("data:") || /\.svg(\?|$)/i.test(src) || JUNK.test(src)) continue;
    let url: string;
    try { url = new URL(src, base).href; } catch { continue; }
    if (!/^https?:/.test(url)) continue;
    // WordPress serves photo-300x200.jpg next to photo.jpg: one entry per photo
    const key = url.replace(/[?#].*$/, "").replace(/-\d+x\d+(?=\.\w+$)/, "").replace(/-scaled(?=\.\w+$)/, "");
    if (!out.has(key)) out.set(key, url);
    if (out.size >= limit) break;
  }
  return [...out.values()];
}

export type Page = { url: string; title: string; excerpt: string; content_text: string; headings: string[]; image_url: string | null; images: string[] };

export function parsePage(html: string, url: string): Page {
  const region = (tag: string) => html.match(new RegExp(`<${tag}\\b[^>]*>([\\s\\S]*)</${tag}>`, "i"))?.[1];
  const body = (region("article") ?? region("main") ?? region("body") ?? html)
    .replace(/<(nav|header|footer|aside|form|figure class="[^"]*(related|share)[^"]*")[\s\S]*?<\/(nav|header|footer|aside|form|figure)>/gi, " ");
  const og = meta(html, "og:image", "og:image:url", "twitter:image");
  const ogUrl = og ? (() => { try { return new URL(og, url).href; } catch { return ""; } })() : "";
  const images = [...new Set([...(ogUrl ? [ogUrl] : []), ...imagesFrom(body, url)])].slice(0, 24);
  const title = meta(html, "og:title", "twitter:title") || stripHtml(region("title") ?? "") || stripHtml(region("h1") ?? "");
  return {
    url, title: title.slice(0, 300),
    excerpt: meta(html, "description", "og:description", "twitter:description").slice(0, 1000),
    content_text: stripHtml(body).slice(0, 20000),
    // The article's outline: its h2 and h3 section titles in order, h3 indented under its h2
    headings: [...new Set([...body.matchAll(/<h([23])\b[^>]*>([\s\S]*?)<\/h\1>/gi)]
      .map((m) => (m[1] === "3" ? "  " : "") + stripHtml(m[2]).slice(0, 150)).filter((h) => h.trim()))].slice(0, 60),
    image_url: images[0] ?? null, images,
  };
}

/** Only public web pages: the server must not be pointed at itself or its private network. */
export function checkUrl(raw: string): URL {
  let u: URL;
  try { u = new URL(raw.trim()); } catch { throw new Error(`Not a web address: ${raw}`); }
  if (!/^https?:$/.test(u.protocol)) throw new Error(`Not a web address: ${raw}`);
  const h = u.hostname.replace(/^\[|\]$/g, "");
  if (/^(localhost|0\.0\.0\.0|127\.|10\.|192\.168\.|169\.254\.|172\.(1[6-9]|2\d|3[01])\.|::1?$|f[cd]|fe80)|\.(local|internal|localhost)$/i.test(h)) {
    throw new Error(`Not a public web address: ${raw}`);
  }
  return u;
}

export async function fetchPage(raw: string): Promise<Page> {
  const u = checkUrl(raw);
  const res = await fetch(u, { redirect: "follow", signal: AbortSignal.timeout(15000), headers: { "User-Agent": "Mozilla/5.0 (compatible; Boardcast Studio/1.0)", Accept: "text/html" } });
  if (!res.ok) throw new Error(`${u.hostname} answered ${res.status}`);
  if (!(res.headers.get("content-type") ?? "").includes("html")) throw new Error(`${u.href} is not a web page`);
  const page = parsePage((await res.text()).slice(0, 3_000_000), res.url || u.href);
  if (!page.title) throw new Error(`No title found at ${u.href}`);
  return { ...page, url: u.href };
}
