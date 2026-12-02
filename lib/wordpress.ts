import { db, must, type Post } from "./db.ts";

type WpPost = {
  id: number; link: string; date_gmt: string; title: { rendered: string }; excerpt: { rendered: string }; content: { rendered: string };
  _embedded?: { "wp:featuredmedia"?: { source_url?: string }[]; "wp:term"?: { taxonomy: string; name: string }[][] };
};

const ENTITIES: Record<string, string> = { "&amp;": "&", "&quot;": '"', "&#039;": "'", "&#8217;": "’", "&#8216;": "‘", "&#8220;": "“", "&#8221;": "”", "&#8211;": "–", "&#8212;": "—", "&nbsp;": " ", "&lt;": "<", "&gt;": ">", "&#038;": "&" };
export const stripHtml = (html: string) =>
  html.replace(/<(script|style)[\s\S]*?<\/\1>/gi, " ").replace(/<[^>]+>/g, " ")
    .replace(/&[#\w]+;/g, (e) => ENTITIES[e] ?? " ").replace(/\s+/g, " ").trim();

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
      categories: (p._embedded?.["wp:term"] ?? []).flat().filter((t) => t.taxonomy === "category").map((t) => t.name),
      published_at: p.date_gmt + "Z",
    }));
    if (rows.length) {
      const existing = new Set(must(await db.from("posts").select("wp_id").in("wp_id", rows.map((r) => r.wp_id))).map((r) => r.wp_id));
      const saved = must(await db.from("posts").upsert(rows, { onConflict: "wp_id" }).select("*")) as Post[];
      fresh.push(...saved.filter((p) => !existing.has(p.wp_id)));
    }
    if (items.length < 100) break;
  }
  return fresh;
}
