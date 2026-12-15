import Link from "next/link";
import { Submit } from "@/components/Submit.tsx";
import { pinImagePath } from "@/lib/pinimage.ts";
import { db, getSettings, must } from "@/lib/db.ts";
import { fmt, localDate } from "@/lib/time.ts";
import { Flash } from "@/components/Flash.tsx";
import { retry } from "@/app/actions.ts";
import { ITEM_SEL, toItem, type ItemRow as Row } from "@/lib/pinitem.ts";
import { PinButton } from "@/components/PinDialog.tsx";


export default async function History({ searchParams }: { searchParams: Promise<{ f?: string; error?: string; ok?: string }> }) {
  const sp = await searchParams;
  const s = await getSettings();
  const f = sp.f === "failed" ? "failed" : sp.f === "published" ? "published" : undefined;
  let q = db.from("schedules").select(ITEM_SEL)
    .in("status", f ? [f] : ["published", "failed", "publishing"]).order("publish_at", { ascending: false }).limit(200);
  const rows = must(await q) as unknown as Row[];
  const boards = must(await db.from("boards").select("id, name").order("name")) as { id: string; name: string }[];
  const today = localDate(new Date(), s.tz), back = f ? `/history?f=${f}` : "/history";
  const total = (await db.from("schedules").select("id", { count: "exact", head: true }).eq("status", "published")).count ?? 0;

  return (
    <>
      <div className="head">
        <div className="stack" style={{ gap: 4 }}>
          <h1>History</h1>
          <span className="muted">{total} pins published in total · every attempt is logged</span>
        </div>
        <nav className="tabs" aria-label="Filter">
          <Link aria-current={!f ? "page" : undefined} href="/history">All</Link>
          <Link aria-current={f === "published" ? "page" : undefined} href="/history?f=published">Published</Link>
          <Link aria-current={f === "failed" ? "page" : undefined} href="/history?f=failed">Failed</Link>
        </nav>
      </div>
      <Flash sp={sp} />
      <div className="card scroll">
        <table>
          <thead><tr><th>When</th><th>Pin</th><th>Board</th><th>Post</th><th>Result</th><th></th></tr></thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.id}>
                <td className="num" style={{ textAlign: "left", whiteSpace: "nowrap" }}>{fmt(r.published_at ?? r.publish_at, s.tz)}</td>
                <td><div className="row" style={{ flexWrap: "nowrap" }}><img className="thumb" style={{ width: 32 }} src={pinImagePath(r.pins)} alt="" /><PinButton className="pin-open link" it={toItem(r, s.tz)} boards={boards} back={back} today={today}>{r.pins.title}</PinButton></div></td>
                <td>{r.boards.name}</td>
                <td className="muted">{new URL(r.pins.posts.url).pathname}</td>
                <td><span className={`tag ${r.status}`}>{r.status}</span>{r.error ? <span className="small" style={{ color: "var(--status-failed-ink)", marginLeft: 8 }}>{r.error}</span> : null}</td>
                <td>{r.status === "published" && r.pinterest_pin_id
                  ? <a className="btn sm" href={`https://www.pinterest.com/pin/${r.pinterest_pin_id}/`} target="_blank" rel="noreferrer">View on Pinterest</a>
                  : r.status === "failed" ? <form action={retry}><input type="hidden" name="schedule_id" value={r.id} /><input type="hidden" name="back" value={back} /><Submit className="btn sm primary">Retry</Submit></form> : null}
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
