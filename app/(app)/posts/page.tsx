import Link from "next/link";
import { Submit } from "@/components/Submit.tsx";
import { Flash } from "@/components/Flash.tsx";
import { Icon } from "@/components/Icon.tsx";
import { allRows, db, getSettings, must } from "@/lib/db.ts";
import { fmt, localDate } from "@/lib/time.ts";
import { lead, peakMonths, pinsOut } from "@/lib/season.ts";
import { SeasonEdit } from "@/components/SeasonEdit.tsx";
import { createFromUrls, createPinsForPost, syncWordPress } from "@/app/actions.ts";

const PER_PAGE = 20;

type Sp = { q?: string; filter?: string; cat?: string; page?: string; error?: string; ok?: string };
type P = { id: string; wp_id: number | null; title: string; url: string; image_url: string | null; categories: string[]; published_at: string | null; peak_months: number[] | null; pins: { id: string; schedules: { status: string; publish_at: string }[] }[] };

export default async function Posts({ searchParams }: { searchParams: Promise<Sp> }) {
  const sp = await searchParams;
  const q = allRows((from, to) => {
    let r = db.from("posts").select("id, wp_id, title, url, image_url, categories, published_at, peak_months, pins(id, schedules(status, publish_at))").order("published_at", { ascending: false }).order("id");
    if (sp.q) r = r.ilike("title", `%${sp.q.replace(/[%_]/g, "")}%`);
    return r.range(from, to);
  });
  const [s, res] = await Promise.all([getSettings(), q]);
  const all = must(res) as unknown as P[];
  const today = localDate(new Date(), s.tz);
  const drafts = (p: P) => p.pins.filter((x) => !x.schedules.some((y) => y.status !== "failed")).length;
  const count = (p: P, st: string) => p.pins.flatMap((x) => x.schedules).filter((x) => x.status === st).length;
  const filters: [string | undefined, string, (p: P) => boolean][] = [
    [undefined, "All", () => true],
    ["review", "To review", (p) => drafts(p) > 0],
    ["unpinned", "No pins yet", (p) => !p.pins.length],
    // Heading into its peak (or in it) and short of pins: the same rule as Today's "Coming into season"
    ["season", "Coming into season", (p) => !!lead(peakMonths(p), today) && pinsOut(p, today) < s.pins_per_post],
  ];
  const main = (p: P) => (p.wp_id ? p.categories[0] : undefined); // blog posts store their main category first
  const cats = [...new Set(all.map(main).filter((c): c is string => !!c))].sort();
  const inCat = all.filter((p) => !sp.cat || main(p) === sp.cat);
  const posts = inCat.filter((filters.find(([k]) => k === sp.filter) ?? filters[0])[2]);
  const qs = (k: string | undefined, cat = sp.cat, page = 1) => `/posts?${new URLSearchParams({ ...(k ? { filter: k } : {}), ...(cat ? { cat } : {}), ...(sp.q ? { q: sp.q } : {}), ...(page > 1 ? { page: String(page) } : {}) })}`;
  const pages = Math.max(1, Math.ceil(posts.length / PER_PAGE));
  const page = Math.min(pages, Math.max(1, Number.parseInt(sp.page ?? "1", 10) || 1));
  const shown = posts.slice((page - 1) * PER_PAGE, page * PER_PAGE);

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
      <form action={createFromUrls} className="card pad addlink">
        <input type="hidden" name="draft" value="on" />
        <input type="hidden" name="count" value={s.pins_per_post} />
        <label className="field grow">Add an article from its link
          <input type="url" name="urls" required placeholder="https://yourblog.com/48-hours-in-porto/" />
        </label>
        <Submit className="btn primary" pending="Reading the page…">Add and make pins</Submit>
      </form>
      <div className="row">
        <nav className="tabs" aria-label="Filter">
          {filters.map(([k, label, f]) => <Link key={label} href={qs(k)} aria-current={sp.filter === k ? "page" : undefined}>{label}<span className="n">{inCat.filter(f).length}</span></Link>)}
        </nav>
        {sp.q ? <span className="chip">Matching “{sp.q}” <Link href={qs(sp.filter)} aria-label="Clear search">×</Link></span> : null}
      </div>

      {cats.length ? (
        <nav className="catbar" aria-label="Blog category">
          <Link className="chip line" href={qs(sp.filter, "")} aria-current={!sp.cat ? "page" : undefined}>All categories</Link>
          {cats.map((c) => <Link key={c} className="chip line" href={qs(sp.filter, c)} aria-current={sp.cat === c ? "page" : undefined}>{c}<span className="n">{all.filter((p) => main(p) === c).length}</span></Link>)}
        </nav>
      ) : null}

      {posts.length ? (
        <div className="card list postlist">
          {shown.map((p) => {
            const d = drafts(p), sch = count(p, "scheduled"), pub = count(p, "published");
            const href = `/studio/${p.id}`;
            return (
              <article key={p.id} className="listrow">
                <Link href={href} className="thumb" tabIndex={-1} aria-hidden="true">
                  {p.image_url ? <img src={p.image_url} alt="" loading="lazy" /> : <Icon name="image" size={20} />}
                </Link>
                <div className="grow">
                  <h3><Link href={href}>{p.title}</Link></h3>
                  <div className="small muted row" style={{ gap: 6 }}>
                    {main(p) ? <span>{main(p)}</span> : <span>{p.wp_id ? "Blog post" : "From a link"}</span>}
                    {p.published_at ? <span>· {fmt(p.published_at, s.tz, { day: "numeric", month: "short", year: "numeric" })}</span> : null}
                    <a href={p.url} target="_blank" rel="noreferrer" aria-label={`Open ${p.title}`} style={{ color: "inherit", display: "inline-flex" }}><Icon name="external" size={14} /></a>
                  </div>
                </div>
                <div className="row status">
                  <SeasonEdit post={p} back={qs(sp.filter, sp.cat, page)} />
                  {d ? <span className="chip accent">{d} to review</span> : null}
                  {sch ? <span className="chip">{sch} scheduled</span> : null}
                  {pub ? <span className="chip ok">{pub} published</span> : null}
                </div>
                <div className="act">
                  {p.pins.length
                    ? <Link className={`btn sm ${d ? "primary" : ""}`} href={href}>{d ? "Review pins" : "Open pins"}</Link>
                    : <form action={createPinsForPost}><input type="hidden" name="post_id" value={p.id} /><Submit pending="Writing pins…" className="btn sm">Make {s.pins_per_post} pins</Submit></form>}
                </div>
              </article>
            );
          })}
        </div>
      ) : null}
      {pages > 1 ? (
        <nav className="pager" aria-label="Pages">
          {page > 1 ? <Link className="btn sm" href={qs(sp.filter, sp.cat, page - 1)}>Previous</Link> : <span />}
          <span className="small muted">Page {page} of {pages} · {posts.length} posts</span>
          {page < pages ? <Link className="btn sm" href={qs(sp.filter, sp.cat, page + 1)}>Next</Link> : <span />}
        </nav>
      ) : null}
      {posts.length ? null : (
        <div className="card empty">
          <Icon name="posts" size={28} />
          <strong>{all.length ? "Nothing here" : "No articles yet"}</strong>
          <span>{all.length ? "Try another filter or category." : "Sync your blog, or add articles from their links."}</span>
          <Link className="btn primary" href="/create">Create pins</Link>
        </div>
      )}
    </>
  );
}
