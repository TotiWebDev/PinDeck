import { allRows, db, must, type Post } from "./db.ts";
import { stripHtml } from "./extract.ts";

type WpPost = { id: number; link: string; date_gmt: string; title: { rendered: string }; categories: number[] };

async function wp(base: string, path: string) {
  const res = await fetch(`${base}/wp-json/wp/v2/${path}`, { signal: AbortSignal.timeout(20_000) });
  if (!res.ok) throw new Error(`WordPress ${res.status} at ${base}/wp-json/wp/v2/${path.split("?")[0]}`);
  return { json: await res.json(), pages: Number(res.headers.get("x-wp-totalpages") ?? 1) };
}

/**
 * Imports the title, link, date and categories of every published post (~3 s per 100).
 * The article text and photos are read later, when pins are made (makePins).
 * Returns posts not seen before, so back-dated or late posts are not missed.
 */
export async function syncPosts(): Promise<Pick<Post, "id" | "wp_id" | "title">[]> {
  const base = process.env.WP_URL!.replace(/\/$/, "");
  const list = (await wp(base, "categories?per_page=100&_fields=id,name,parent")).json as { id: number; name: string; parent: number }[];
  const byId = new Map(list.map((c) => [c.id, c]));
  const top = (id: number) => { let c = byId.get(id); while (c?.parent && byId.has(c.parent)) c = byId.get(c.parent); return c; };
  const items: WpPost[] = [];
  for (let page = 1, pages = 1; page <= Math.min(pages, 20); page++) {
    const r = await wp(base, `posts?per_page=100&page=${page}&status=publish&orderby=date&order=desc&_fields=id,link,date_gmt,title,categories`);
    items.push(...r.json); pages = r.pages;
  }
  // Only these columns: a later sync keeps the text and photos already read from the article
  const rows = items.map((p) => ({
    wp_id: p.id, url: p.link, title: stripHtml(p.title.rendered), published_at: p.date_gmt + "Z",
    // The main (top-level) category comes first: the Posts page filters on categories[0]
    categories: [...new Set([top(p.categories[0])?.name, ...p.categories.map((id) => byId.get(id)?.name)].filter((x): x is string => !!x).map(stripHtml))],
  }));
  if (!rows.length) return [];
  // A post first added from its URL becomes this WordPress post, instead of a duplicate
  for (const r of must(await db.from("posts").select("id, url").is("wp_id", null).in("url", rows.map((r) => r.url)))) {
    must(await db.from("posts").update({ wp_id: rows.find((x) => x.url === r.url)!.wp_id }).eq("id", r.id));
  }
  const existing = new Set(must(await allRows((from, to) => db.from("posts").select("wp_id").not("wp_id", "is", null).order("id").range(from, to))).map((r) => r.wp_id));
  // Nothing comes back from the upsert (select("*") once sent every article's text on each run); only new posts are read
  must(await db.from("posts").upsert(rows, { onConflict: "wp_id" }));
  const fresh = rows.map((r) => r.wp_id).filter((id) => !existing.has(id));
  if (!fresh.length) return [];
  return must(await db.from("posts").select("id, wp_id, title").in("wp_id", fresh)) as Pick<Post, "id" | "wp_id" | "title">[];
}
