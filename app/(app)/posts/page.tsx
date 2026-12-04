import Link from "next/link";
import { Submit } from "@/components/Submit.tsx";
import { Flash } from "@/components/Flash.tsx";
import { Icon } from "@/components/Icon.tsx";
import { db, getSettings, must } from "@/lib/db.ts";
import { fmt } from "@/lib/time.ts";
import { createPinsForPost, syncWordPress } from "@/app/actions.ts";

type Sp = { q?: string; filter?: string; error?: string; ok?: string };
type P = { id: string; wp_id: number | null; title: string; url: string; image_url: string | null; categories: string[]; published_at: string | null; pins: { id: string; schedules: { status: string }[] }[] };

export default async function Posts({ searchParams }: { searchParams: Promise<Sp> }) {
  const sp = await searchParams;
  const s = await getSettings();
  let q = db.from("posts").select("id, wp_id, title, url, image_url, categories, published_at, pins(id, schedules(status))").order("published_at", { ascending: false }).limit(300);
  if (sp.q) q = q.ilike("title", `%${sp.q.replace(/[%_]/g, "")}%`);
  const all = must(await q) as unknown as P[];
  const drafts = (p: P) => p.pins.filter((x) => !x.schedules.some((y) => y.status !== "failed")).length;
  const count = (p: P, st: string) => p.pins.flatMap((x) => x.schedules).filter((x) => x.status === st).length;
  const filters: [string | undefined, string, (p: P) => boolean][] = [
    [undefined, "All", () => true],
    ["review", "To review", (p) => drafts(p) > 0],
    ["unpinned", "No pins yet", (p) => !p.pins.length],
  ];
  const posts = all.filter((filters.find(([k]) => k === sp.filter) ?? filters[0])[2]);
  const qs = (k?: string) => `/posts?${new URLSearchParams({ ...(k ? { filter: k } : {}), ...(sp.q ? { q: sp.q } : {}) })}`;

  return (
    <>
      <div className="head">
        <div>
          <h1>Posts and pins</h1>
          <p className="sub">Your articles and the pins made from them · blog synced {s.wp_last_sync ? fmt(s.wp_last_sync, s.tz) : "never"}</p>
        </div>
        <div className="row">
          <form action={syncWordPress}><Submit pending="Syncing…" className="btn">Sync blog</Submit></form>
          <Link className="btn primary" href="/create"><Icon name="link" />Add from links</Link>
        </div>
      </div>
      <Flash sp={sp} />
      <div className="row">
        <nav className="tabs" aria-label="Filter">
          {filters.map(([k, label, f]) => <Link key={label} href={qs(k)} aria-current={sp.filter === k ? "page" : undefined}>{label}<span className="n">{all.filter(f).length}</span></Link>)}
        </nav>
        {sp.q ? <span className="chip">Matching “{sp.q}” <Link href={qs(sp.filter)} aria-label="Clear search">×</Link></span> : null}
      </div>

      {posts.length ? (
        <div className="masonry">
          {posts.map((p) => {
            const d = drafts(p), sch = count(p, "scheduled"), pub = count(p, "published");
            const href = `/studio/${p.id}`;
            return (
              <article key={p.id} className="pcard">
                <Link href={href} className="pic" tabIndex={-1} aria-hidden="true">
                  {p.image_url ? <img src={p.image_url} alt="" loading="lazy" /> : <span className="none"><Icon name="image" size={28} /></span>}
                  <span className="over">
                    {d ? <span className="chip">{d} to review</span> : null}
                    {sch ? <span className="chip">{sch} scheduled</span> : null}
                    {pub ? <span className="chip">{pub} published</span> : null}
                  </span>
                </Link>
                <h3><Link href={href}>{p.title}</Link></h3>
                <div className="meta small muted">
                  <span>{p.wp_id ? "Blog post" : "From a link"}{p.published_at ? ` · ${fmt(p.published_at, s.tz, { day: "numeric", month: "short", year: "numeric" })}` : ""}</span>
                  <a href={p.url} target="_blank" rel="noreferrer" aria-label={`Open ${p.title}`} style={{ color: "inherit", display: "inline-flex" }}><Icon name="external" size={14} /></a>
                </div>
                <div style={{ padding: "0 4px" }}>
                  {p.pins.length
                    ? <Link className={`btn sm ${d ? "primary" : ""}`} href={href}>{d ? "Review pins" : "Open pins"}</Link>
                    : <form action={createPinsForPost}><input type="hidden" name="post_id" value={p.id} /><Submit pending="Writing pins…" className="btn sm">Make {s.pins_per_post} pins</Submit></form>}
                </div>
              </article>
            );
          })}
        </div>
      ) : (
        <div className="card empty">
          <Icon name="posts" size={28} />
          <strong>{all.length ? "Nothing here" : "No articles yet"}</strong>
          <span>{all.length ? "Try another filter." : "Sync your blog, or add articles from their links."}</span>
          <Link className="btn primary" href="/create">Create pins</Link>
        </div>
      )}
    </>
  );
}
