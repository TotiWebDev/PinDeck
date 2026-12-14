import { db, must, type Post } from "./db.ts";
import { imagesFrom, stripHtml } from "./extract.ts";

type WpPost = {
  id: number; link: string; date_gmt: string; title: { rendered: string }; excerpt: { rendered: string }; content: { rendered: string };
  _embedded?: { "wp:featuredmedia"?: { source_url?: string }[]; "wp:term"?: { taxonomy: string; name: string }[][] };
};

const PER = 20; // the blog takes ~8 s per 20 posts with content; 100 at once took 20 s+ and sometimes failed
const fields = "id,link,date_gmt,title,excerpt,content,_links,_embedded";

async function fetchChunk(base: string, offset: number) {
  const q = new URLSearchParams({ per_page: String(PER), offset: String(offset), _embed: "wp:featuredmedia,wp:term", _fields: fields, orderby: "date", order: "desc", status: "publish" });
  const res = await fetch(`${base}/wp-json/wp/v2/posts?${q}`, { signal: AbortSignal.timeout(20_000) });
  if (!res.ok) throw new Error(`WordPress ${res.status} at ${base}/wp-json/wp/v2/posts`);
  return { items: (await res.json()) as WpPost[], total: Number(res.headers.get("x-wp-total") ?? 0) };
}

/** Upserts posts; returns the ones not seen before. */
async function save(items: WpPost[]): Promise<Post[]> {
  const rows = items.map((p) => ({
    wp_id: p.id, url: p.link, title: stripHtml(p.title.rendered), excerpt: stripHtml(p.excerpt.rendered),
    content_text: stripHtml(p.content.rendered).slice(0, 20000),
    image_url: p._embedded?.["wp:featuredmedia"]?.[0]?.source_url ?? null,
    images: [...new Set([p._embedded?.["wp:featuredmedia"]?.[0]?.source_url, ...imagesFrom(p.content.rendered, p.link)].filter((x): x is string => !!x))].slice(0, 24),
    categories: (p._embedded?.["wp:term"] ?? []).flat().filter((t) => t.taxonomy === "category").map((t) => t.name),
    published_at: p.date_gmt + "Z",
  }));
  if (!rows.length) return [];
  // A post first added from its URL becomes this WordPress post, instead of a duplicate
  for (const r of must(await db.from("posts").select("id, url").is("wp_id", null).in("url", rows.map((r) => r.url)))) {
    must(await db.from("posts").update({ wp_id: rows.find((x) => x.url === r.url)!.wp_id }).eq("id", r.id));
  }
  const existing = new Set(must(await db.from("posts").select("wp_id").in("wp_id", rows.map((r) => r.wp_id))).map((r) => r.wp_id));
  const saved = must(await db.from("posts").upsert(rows, { onConflict: "wp_id" }).select("*")) as Post[];
  return saved.filter((p) => !existing.has(p.wp_id));
}

/**
 * Imports the newest posts (`fresh`, so back-dated or late posts are not missed), then keeps filling in
 * the back catalogue for up to ~30 s, resuming on the next run. Fits in a 60 s function.
 */
export async function syncPosts(): Promise<{ fresh: Post[]; backfilled: number }> {
  const base = process.env.WP_URL!.replace(/\/$/, "");
  const t0 = Date.now();
  const first = await fetchChunk(base, 0);
  const fresh = await save(first.items);
  let backfilled = 0;
  while (Date.now() - t0 < 30_000) {
    const { count } = await db.from("posts").select("id", { count: "exact", head: true }).not("wp_id", "is", null);
    const stored = count ?? 0;
    if (stored >= first.total) break;
    // shortcut: resumes from the stored count (5 overlap); posts deleted on WordPress but kept here can make it skip a few old ones, add those by URL.
    try {
      const { items } = await fetchChunk(base, Math.max(0, stored - 5));
      const n = (await save(items)).length;
      backfilled += n;
      if (!items.length || !n) break;
    } catch { break; } // a slow or failing chunk is retried on the next run
  }
  return { fresh, backfilled };
}
