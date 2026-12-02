import Link from "next/link";
import { Submit } from "@/components/Submit.tsx";
import { pinImagePath } from "@/lib/pinimage.ts";
import { db, getSettings, must } from "@/lib/db.ts";
import { fmt } from "@/lib/time.ts";
import { Flash } from "@/components/Flash.tsx";
import { retry } from "@/app/actions.ts";

type Row = { id: string; publish_at: string; published_at: string | null; status: string; error: string | null; pinterest_pin_id: string | null; attempts: number; boards: { name: string }; pins: { id: string; title: string; updated_at: string; posts: { id: string; url: string } } };

export default async function History({ searchParams }: { searchParams: Promise<{ f?: string; error?: string; ok?: string }> }) {
  const sp = await searchParams;
  const s = await getSettings();
  const f = sp.f === "failed" ? "failed" : sp.f === "published" ? "published" : undefined;
  let q = db.from("schedules").select("id, publish_at, published_at, status, error, pinterest_pin_id, attempts, boards(name), pins(id, title, updated_at, posts(id, url))")
    .in("status", f ? [f] : ["published", "failed", "publishing"]).order("publish_at", { ascending: false }).limit(200);
  const rows = must(await q) as unknown as Row[];
  const total = (await db.from("schedules").select("id", { count: "exact", head: true }).eq("status", "published")).count ?? 0;

  return (
    <>
      <div className="head">
        <div className="stack" style={{ gap: 4 }}>
          <h1>History</h1>
          <span className="muted">{total} pins published in total · every attempt is logged</span>
        </div>
        <div className="row">
          <Link className="btn" aria-current={!f ? "page" : undefined} href="/history">All</Link>
          <Link className="btn" aria-current={f === "published" ? "page" : undefined} href="/history?f=published">Published</Link>
          <Link className="btn" aria-current={f === "failed" ? "page" : undefined} href="/history?f=failed">Failed</Link>
        </div>
      </div>
      <Flash sp={sp} />
      <div className="card scroll">
        <table>
          <thead><tr><th>When</th><th>Pin</th><th>Board</th><th>Post</th><th>Result</th><th></th></tr></thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.id}>
                <td className="num" style={{ textAlign: "left", whiteSpace: "nowrap" }}>{fmt(r.published_at ?? r.publish_at, s.tz)}</td>
                <td><div className="row" style={{ flexWrap: "nowrap" }}><img className="thumb" style={{ width: 24 }} src={pinImagePath(r.pins)} alt="" /><Link href={`/studio/${r.pins.posts.id}`}>{r.pins.title}</Link></div></td>
                <td>{r.boards.name}</td>
                <td className="muted">{new URL(r.pins.posts.url).pathname}</td>
                <td><span className={`tag ${r.status}`}>{r.status}</span>{r.error ? <span className="small" style={{ color: "var(--status-failed-ink)", marginLeft: 8 }}>{r.error}</span> : null}</td>
                <td>{r.status === "published" && r.pinterest_pin_id
                  ? <a className="btn ghost" href={`https://www.pinterest.com/pin/${r.pinterest_pin_id}/`} target="_blank" rel="noreferrer">View on Pinterest</a>
                  : r.status === "failed" ? <form action={retry}><input type="hidden" name="schedule_id" value={r.id} /><Submit className="btn">Retry</Submit></form> : null}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {!rows.length ? <p className="muted" style={{ padding: 16 }}>Nothing published yet.</p> : null}
      </div>
    </>
  );
}
