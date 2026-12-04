import Link from "next/link";
import { Submit } from "@/components/Submit.tsx";
import { Flash } from "@/components/Flash.tsx";
import { Steps } from "@/components/Steps.tsx";
import { Icon } from "@/components/Icon.tsx";
import { db, getSettings, must } from "@/lib/db.ts";
import { fmt } from "@/lib/time.ts";
import { createFromUrls, createPinsForPost, syncWordPress } from "@/app/actions.ts";

// Reading 20 pages and writing their pins with Gemini takes a while
export const maxDuration = 300;

export default async function Create({ searchParams }: { searchParams: Promise<{ error?: string; ok?: string }> }) {
  const sp = await searchParams;
  const s = await getSettings();
  type P = { id: string; title: string; image_url: string | null; published_at: string | null; pins: { id: string }[] };
  const recent = (must(await db.from("posts").select("id, title, image_url, published_at, pins(id)").order("published_at", { ascending: false }).limit(40)) as P[])
    .filter((p) => !p.pins.length).slice(0, 5);

  return (
    <>
      <div className="head">
        <div>
          <h1>Create pins</h1>
          <p className="sub">Start from any article: paste its link, or pick a post from your blog.</p>
        </div>
      </div>
      <Steps at={1} />
      <Flash sp={sp} />

      <div className="split">
        <form action={createFromUrls} className="card pad stack" style={{ gap: 20 }}>
          <div className="card-head">
            <h2>Create pins from links</h2>
            <span className="chip">Up to 20 at a time</span>
          </div>
          <label className="field">Article links, one per line
            <textarea name="urls" rows={8} required placeholder={"https://yourblog.com/48-hours-in-porto/\nhttps://yourblog.com/kyoto-on-a-budget/"} />
          </label>
          <div className="grid2">
            <label className="box check">
              <input type="checkbox" name="draft" defaultChecked />
              <span><strong>Write pins with Gemini now</strong><br /><span className="small muted">Titles, descriptions and image text, from each article’s own words.</span></span>
            </label>
            <label className="field">Pins per article
              <input type="number" name="count" min={1} max={10} defaultValue={s.pins_per_post} />
            </label>
          </div>
          <div className="box row small" style={{ alignItems: "flex-start", flexWrap: "nowrap" }}>
            <Icon name="image" />
            <span>Boardcast Studio reads each page’s title, text and <strong>every photo in it</strong>. Next you choose the photo for each pin, check the words, and nothing is scheduled until you confirm it.</span>
          </div>
          <div><Submit className="btn primary" pending="Reading pages and writing pins…"><Icon name="spark" />Add articles</Submit></div>
        </form>

        <aside className="stack">
          <section className="card pad stack" aria-labelledby="blog-h" style={{ gap: 14 }}>
            <div className="card-head">
              <h2 id="blog-h">From your blog</h2>
              <form action={syncWordPress}><Submit pending="Syncing…" className="btn sm">Sync</Submit></form>
            </div>
            <p className="small muted">{process.env.WP_URL ? process.env.WP_URL.replace(/^https?:\/\//, "") : "WordPress"} · synced {s.wp_last_sync ? fmt(s.wp_last_sync, s.tz) : "never"}</p>
            {recent.length ? (
              <div className="list">
                {recent.map((p) => (
                  <div key={p.id} className="listrow">
                    {p.image_url ? <img src={p.image_url} alt="" width={48} height={48} style={{ objectFit: "cover", borderRadius: 12, flex: "none" }} /> : null}
                    <span className="grow small" style={{ fontWeight: 600 }}>{p.title}</span>
                    <form action={createPinsForPost}><input type="hidden" name="post_id" value={p.id} /><Submit pending="Writing…" className="btn sm" aria-label={`Make pins for ${p.title}`}>Make pins</Submit></form>
                  </div>
                ))}
              </div>
            ) : <p className="small muted">Every post has pins. <Link href="/posts">See all posts</Link></p>}
          </section>
        </aside>
      </div>
    </>
  );
}
