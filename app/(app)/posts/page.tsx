import Link from "next/link";
import { Submit } from "@/components/Submit.tsx";
import { db, getSettings, must } from "@/lib/db.ts";
import { fmt } from "@/lib/time.ts";
import { Flash } from "@/components/Flash.tsx";
import { createPinsForPost, syncWordPress } from "@/app/actions.ts";

type Sp = { q?: string; filter?: string; error?: string; ok?: string };

export default async function Posts({ searchParams }: { searchParams: Promise<Sp> }) {
  const sp = await searchParams;
  const s = await getSettings();
  let q = db.from("posts").select("id, title, url, image_url, categories, published_at, pins(id, schedules(status))").order("published_at", { ascending: false }).limit(300);
  if (sp.q) q = q.ilike("title", `%${sp.q.replace(/[%_]/g, "")}%`);
  type P = { id: string; title: string; url: string; image_url: string | null; categories: string[]; published_at: string | null; pins: { id: string; schedules: { status: string }[] }[] };
  let posts = must(await q) as unknown as P[];
  if (sp.filter === "unpinned") posts = posts.filter((p) => !p.pins.length);
  const count = (p: P, st: string) => p.pins.flatMap((x) => x.schedules).filter((x) => x.status === st).length;

  return (
    <>
      <div className="head">
        <div className="stack" style={{ gap: 4 }}>
          <h1>Posts</h1>
          <span className="muted">From your WordPress blog · last synced {s.wp_last_sync ? fmt(s.wp_last_sync, s.tz) : "never"}</span>
        </div>
        <form action={syncWordPress}><Submit pending="Syncing…" className="btn primary">Sync WordPress</Submit></form>
      </div>
      <Flash sp={sp} />
      <div className="row">
        <Link className="btn" aria-current={!sp.filter ? "page" : undefined} href="/posts">All</Link>
        <Link className="btn" aria-current={sp.filter === "unpinned" ? "page" : undefined} href="/posts?filter=unpinned">Never pinned</Link>
        {sp.q ? <span className="muted">Matching “{sp.q}”</span> : null}
      </div>
      <div className="card scroll">
        <table>
          <thead><tr><th>Post</th><th>Categories</th><th>Published</th><th className="num">Pins</th><th className="num">Scheduled</th><th className="num">Published</th><th></th></tr></thead>
          <tbody>
            {posts.map((p) => (
              <tr key={p.id}>
                <td><div className="row" style={{ flexWrap: "nowrap" }}>
                  {p.image_url ? <img src={p.image_url} alt="" width={40} height={40} style={{ objectFit: "cover", borderRadius: 4 }} /> : null}
                  <a href={p.url} target="_blank" rel="noreferrer">{p.title}</a>
                </div></td>
                <td className="muted">{p.categories.join(", ")}</td>
                <td className="muted" style={{ whiteSpace: "nowrap" }}>{p.published_at ? fmt(p.published_at, s.tz, { day: "numeric", month: "short", year: "numeric" }) : "—"}</td>
                <td className="num">{p.pins.length}</td>
                <td className="num">{count(p, "scheduled")}</td>
                <td className="num">{count(p, "published")}</td>
                <td>{p.pins.length
                  ? <Link className="btn" href={`/studio/${p.id}`}>Open Studio</Link>
                  : <form action={createPinsForPost}><input type="hidden" name="post_id" value={p.id} /><Submit pending="Writing pins with Gemini…" className="btn accent">Make {s.pins_per_post} pins</Submit></form>}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {!posts.length ? <p className="muted" style={{ padding: 16 }}>No posts yet. Press “Sync WordPress” to import them.</p> : null}
      </div>
    </>
  );
}
