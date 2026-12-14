import { db, getSettings, must } from "@/lib/db.ts";
import { MIN_PINS, WINDOW, summarize, type Row, type StatPin } from "@/lib/stats.ts";
import { fmt } from "@/lib/time.ts";

type Sched = {
  published_at: string; boards: { name: string } | null; pins: { templates: { name: string } | null } | null;
  pin_stats: { day: string; impressions: number; outbound_clicks: number; saves: number }[];
};

const WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
const n1 = (x: number) => x.toLocaleString("en-GB", { maximumFractionDigits: 1 });

export default async function Insights() {
  const s = await getSettings();
  // shortcut: Supabase returns at most 1000 rows, so this covers the newest 1000 pins of the last 120 days; page through .range() if you ever publish more
  const rows = must(await db.from("schedules")
    .select("published_at, boards(name), pins(templates(name)), pin_stats(day, impressions, outbound_clicks, saves)")
    .eq("status", "published").gte("published_at", new Date(Date.now() - 120 * 86_400_000).toISOString())
    .order("published_at", { ascending: false })) as unknown as Sched[];

  const pins: StatPin[] = rows.filter((r) => r.pin_stats.length).map((r) => ({
    publishedAt: r.published_at, days: r.pin_stats,
    group: {
      hour: `${fmt(r.published_at, s.tz, { hour: "2-digit", hourCycle: "h23" })}:00`,
      weekday: fmt(r.published_at, s.tz, { weekday: "short" }),
      board: r.boards?.name ?? "Deleted board",
      template: r.pins?.templates?.name ?? "No style",
    },
  }));
  const hours = summarize(pins, "hour");
  const judged = hours.reduce((t, r) => t + r.pins, 0);
  const tables: [string, string, Row[]][] = [
    ["Time of day", "Hour the pin went out, in your timezone", hours],
    ["Day of week", "", summarize(pins, "weekday").sort((a, b) => WEEKDAYS.indexOf(a.key) - WEEKDAYS.indexOf(b.key))],
    ["Board", "", summarize(pins, "board")],
    ["Pin style", "The template each pin was made with", summarize(pins, "template")],
  ];
  const best = hours.filter((r) => r.pins >= MIN_PINS).slice(0, 3);

  return (
    <>
      <div className="head">
        <div className="stack" style={{ gap: 4 }}>
          <h1>Insights</h1>
          <span className="muted">Each pin is measured on its first {WINDOW} days on Pinterest: average outbound clicks (visits to the blog), impressions and saves per pin.</span>
        </div>
      </div>
      <section className="card pad stack" aria-labelledby="best-h" style={{ gap: 8 }}>
        <h2 id="best-h">Best times to post</h2>
        {best.length
          ? <p>{best.map((r) => `${r.key} (${n1(r.clicks)} clicks a pin)`).join(", ")}. Make sure they are in Settings → Schedule → Times of day.</p>
          : <p className="muted">Not enough data yet: a time needs {MIN_PINS} pins that are at least {WINDOW + 2} days old. {judged} pins are ready so far, {pins.length - judged} more are still collecting data.</p>}
        <p className="small muted">Pinterest sends most views through search over weeks, so posting time usually matters less than board and pin style. Analytics are fetched daily, only for pins published from this app in the last 90 days.</p>
      </section>
      {tables.map(([title, note, data]) => (
        <section key={title} className="card scroll" aria-label={title}>
          <table>
            <thead><tr><th>{title}{note ? <span className="small muted" style={{ fontWeight: 400, marginLeft: 8 }}>{note}</span> : null}</th><th className="num">Pins</th><th className="num">Clicks / pin</th><th className="num">Impressions / pin</th><th className="num">Click rate</th><th className="num">Saves / pin</th></tr></thead>
            <tbody>
              {data.map((r) => (
                <tr key={r.key}>
                  <td>{r.key}{r.pins < MIN_PINS ? <span className="small muted" style={{ marginLeft: 8 }}>few pins</span> : null}</td>
                  <td className="num">{r.pins}</td>
                  <td className="num">{n1(r.clicks)}</td>
                  <td className="num">{n1(r.impressions)}</td>
                  <td className="num">{(r.ctr * 100).toFixed(1)}%</td>
                  <td className="num">{n1(r.saves)}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {!data.length ? <p className="muted" style={{ padding: 16 }}>No pins old enough to compare yet.</p> : null}
        </section>
      ))}
    </>
  );
}
