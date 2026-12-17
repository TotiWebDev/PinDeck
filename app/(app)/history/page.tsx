import Link from "next/link";
import { Submit } from "@/components/Submit.tsx";
import { pinImagePath } from "@/lib/pinimage.ts";
import { db, getSettings, must } from "@/lib/db.ts";
import { addDays, fmt, localDate } from "@/lib/time.ts";
import { groupBy, totals, type Group } from "@/lib/results.ts";
import { Flash } from "@/components/Flash.tsx";
import { retry } from "@/app/actions.ts";
import { ITEM_SEL, toItem, type ItemRow as Row } from "@/lib/pinitem.ts";
import { PinButton } from "@/components/PinDialog.tsx";


type Fig = { impressions: number | null; saves: number | null; outbound_clicks: number | null };
type M = Fig & { publish_at: string; stats_at: string; boards: { name: string } | null; pins: { templates: { name: string } | null } | null };

export default async function History({ searchParams }: { searchParams: Promise<{ f?: string; error?: string; ok?: string }> }) {
  const sp = await searchParams;
  const s = await getSettings();
  const f = sp.f === "failed" ? "failed" : sp.f === "published" ? "published" : sp.f === "top" ? "top" : undefined;
  let q = db.from("schedules").select(`${ITEM_SEL}, impressions, saves, outbound_clicks`)
    .in("status", f === "top" ? ["published"] : f ? [f] : ["published", "failed", "publishing"]);
  q = f === "top" ? q.not("outbound_clicks", "is", null).order("outbound_clicks", { ascending: false }).order("impressions", { ascending: false }) : q.order("publish_at", { ascending: false });
  const rows = must(await q.limit(200)) as unknown as (Row & Fig)[];
  // Every measured pin of the last 120 days (the ones the tick keeps fresh), for the totals and "what works"
  const measured = must(await db.from("schedules").select("publish_at, impressions, saves, outbound_clicks, stats_at, boards(name), pins(templates(name))")
    .eq("status", "published").not("outbound_clicks", "is", null).gte("published_at", addDays(localDate(new Date(), s.tz), -120)).limit(5000)) as unknown as M[];
  const t = totals(measured);
  const updated = measured.reduce((a, r) => (r.stats_at > a ? r.stats_at : a), "");
  const works: [string, Group[]][] = [
    ["Boards", groupBy(measured, (r) => r.boards?.name ?? null)],
    ["Pin designs", groupBy(measured, (r) => r.pins?.templates?.name ?? "Own layout")],
    ["Time posted", groupBy(measured, (r) => `${fmt(r.publish_at, s.tz, { hour: "2-digit", hourCycle: "h23" })}:00`)],
  ];
  // Pinterest's latest refusal of figures, and how many pins it applies to (empty until migration 0014 runs)
  const refused = (await db.from("schedules").select("stats_error", { count: "exact" }).eq("status", "published").not("stats_error", "is", null).order("stats_at", { ascending: false }).limit(1));
  const refusal = refused.data?.[0]?.stats_error as string | undefined;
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
          <Link aria-current={f === "top" ? "page" : undefined} href="/history?f=top">Top pins</Link>
          <Link aria-current={f === "failed" ? "page" : undefined} href="/history?f=failed">Failed</Link>
        </nav>
      </div>
      <Flash sp={sp} />
      <section className="card pad stack" aria-labelledby="results-h" style={{ gap: 16 }}>
        <div className="card-head">
          <h2 id="results-h">Pin results</h2>
          <span className="small muted">{t.pins ? `Pinterest figures over each pin’s last 90 days · updated ${fmt(updated, s.tz)}` : "No figures yet"}</span>
        </div>
        {refusal ? (
          <div className="notice" role="status">
            <strong>Pinterest refused the figures for {refused.count} {refused.count === 1 ? "pin" : "pins"}.</strong> Its answer: “{refusal}”
            {/sandbox/i.test(refusal) ? " Your app uses Pinterest’s sandbox (Trial access), which has no figures for real pins: ask Pinterest for Standard access, then remove PINTEREST_API_BASE in Vercel." : / 40[13] /.test(refusal) ? " Reconnecting Pinterest in Settings renews the app’s permissions." : ""} The app asks again once a day.
          </div>
        ) : null}
        {t.pins ? (
          <>
            <div className="kpis" aria-label="Totals">
              {([["Visits to your blog", t.clicks, "outbound clicks", "scheduled"], ["Saves", t.saves, "pins saved by others", ""], ["Impressions", t.impressions, "times your pins were seen", ""], ["Pins measured", t.pins, "published in the last 120 days", ""]] as const).map(([l, v, n, c]) => (
                <div key={l} className={`kpi ${c}`}><span className="label">{l}</span><span className="v">{v.toLocaleString("en-GB")}</span><span className="n">{n}</span></div>
              ))}
            </div>
            <div className="works">
              {works.map(([name, gs]) => (
                <div key={name} className="stack" style={{ gap: 8 }}>
                  <div className="row between"><h3>{name}</h3><span className="small muted">visits per pin</span></div>
                  {gs.length ? gs.slice(0, 5).map((g, i) => (
                    <div key={g.label} className={`work-row${i ? "" : " lead"}`}>
                      <span className="grow ellipsis">{g.label} <span className="small muted">· {g.pins} pins</span></span>
                      <span className="num">{g.perPin.toFixed(1)}</span>
                      <span className="work-bar" style={{ width: `${gs[0].perPin ? (g.perPin / gs[0].perPin) * 100 : 0}%` }} />
                    </div>
                  )) : <p className="small muted">Needs at least 2 measured pins in a group.</p>}
                </div>
              ))}
            </div>
          </>
        ) : <p className="muted">Figures for published pins appear here within a day. They come from Pinterest: impressions, saves and visits to your blog.</p>}
      </section>
      <div className="card scroll">
        <table>
          <thead><tr><th>When</th><th>Pin</th><th>Board</th><th>Post</th><th>Result</th><th className="num">Seen</th><th className="num">Saves</th><th className="num">Visits</th><th></th></tr></thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.id}>
                <td className="num" style={{ textAlign: "left", whiteSpace: "nowrap" }}>{fmt(r.published_at ?? r.publish_at, s.tz)}</td>
                <td><div className="row" style={{ flexWrap: "nowrap" }}><img className="thumb" style={{ width: 32 }} src={pinImagePath(r.pins)} alt="" /><PinButton className="pin-open link" it={toItem(r, s.tz)} boards={boards} back={back} today={today}>{r.pins.title}</PinButton></div></td>
                <td>{r.boards.name}</td>
                <td className="muted">{new URL(r.pins.posts.url).pathname}</td>
                <td><span className={`tag ${r.status}`}>{r.status}</span>{r.error ? <span className="small" style={{ color: "var(--status-failed-ink)", marginLeft: 8 }}>{r.error}</span> : null}</td>
                {[r.impressions, r.saves, r.outbound_clicks].map((v, i) => <td key={i} className={`num${v === null ? " muted" : ""}`}>{v === null ? "–" : v.toLocaleString("en-GB")}</td>)}
                <td>{r.status === "published" && r.pinterest_pin_id
                  ? <a className="btn sm" href={`https://www.pinterest.com/pin/${r.pinterest_pin_id}/`} target="_blank" rel="noreferrer">View on Pinterest</a>
                  : r.status === "failed" ? <form action={retry}><input type="hidden" name="schedule_id" value={r.id} /><input type="hidden" name="back" value={back} /><Submit className="btn sm primary">Retry</Submit></form> : null}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {!rows.length ? <p className="muted" style={{ padding: 16 }}>{f === "top" ? "No figures yet: they arrive within a day of a pin going out." : "Nothing published yet."}</p> : null}
      </div>
    </>
  );
}
