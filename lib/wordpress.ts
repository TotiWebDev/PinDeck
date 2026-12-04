import { db, must, type Post } from "./db.ts";
import { imagesFrom, stripHtml } from "./extract.ts";

type WpPost = {
  id: number; link: string; date_gmt: string; title: { rendered: string }; excerpt: { rendered: string }; content: { rendered: string };
  _embedded?: { "wp:featuredmedia"?: { source_url?: string }[]; "wp:term"?: { taxonomy: string; name: string }[][] };
};

/** Imports the latest 100 published posts (all, up to 1000, when `all`). Returns posts not seen before, so back-dated or late posts are not missed. */
export async function syncPosts(all: boolean): Promise<Post[]> {
  const base = process.env.WP_URL!.replace(/\/$/, "");
  const fresh: Post[] = [];
  for (let page = 1; page <= (all ? 10 : 1); page++) {
    const q = new URLSearchParams({ per_page: "100", page: String(page), _embed: "wp:featuredmedia,wp:term", orderby: "date", order: "desc", status: "publish" });
    const res = await fetch(`${base}/wp-json/wp/v2/posts?${q}`);
    if (res.status === 400 && page > 1) break; // past the last page
    if (!res.ok) throw new Error(`WordPress ${res.status} at ${base}/wp-json/wp/v2/posts`);
    const items = (await res.json()) as WpPost[];
    const rows = items.map((p) => ({
      wp_id: p.id, url: p.link, title: stripHtml(p.title.rendered), excerpt: stripHtml(p.excerpt.rendered),
      content_text: stripHtml(p.content.rendered).slice(0, 20000),
      image_url: p._embedded?.["wp:featuredmedia"]?.[0]?.source_url ?? null,
      images: [...new Set([p._embedded?.["wp:featuredmedia"]?.[0]?.source_url, ...imagesFrom(p.content.rendered, p.link)].filter((x): x is string => !!x))].slice(0, 24),
      categories: (p._embedded?.["wp:term"] ?? []).flat().filter((t) => t.taxonomy === "category").map((t) => t.name),
      published_at: p.date_gmt + "Z",
    }));
    if (rows.length) {
      // A post first added from its URL becomes this WordPress post, instead of a duplicate
      for (const r of must(await db.from("posts").select("id, url").is("wp_id", null).in("url", rows.map((r) => r.url)))) {
        must(await db.from("posts").update({ wp_id: rows.find((x) => x.url === r.url)!.wp_id }).eq("id", r.id));
      }
      const existing = new Set(must(await db.from("posts").select("wp_id").in("wp_id", rows.map((r) => r.wp_id))).map((r) => r.wp_id));
      const saved = must(await db.from("posts").upsert(rows, { onConflict: "wp_id" }).select("*")) as Post[];
      fresh.push(...saved.filter((p) => !existing.has(p.wp_id)));
    }
    if (items.length < 100) break;
  }
  return fresh;
}
