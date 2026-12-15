import Link from "next/link";
import { Flash } from "@/components/Flash.tsx";
import { Icon } from "@/components/Icon.tsx";
import { pinImagePath } from "@/lib/pinimage.ts";
import { ITEM_SEL, hm, toItem, type ItemRow } from "@/lib/pinitem.ts";
import { db, getSettings, must } from "@/lib/db.ts";
import { addDays, dayDiff, fmt, localDate, zonedToUtc } from "@/lib/time.ts";
import { CalendarGrid, FilterSelect } from "./CalendarGrid.tsx";

type Sp = { view?: string; m?: string; w?: string; day?: string; board?: string; status?: string; edit?: string; error?: string; ok?: string };
const DATE = /^\d{4}-\d{2}-\d{2}$/;
const monday = (d: string) => addDays(d, -((new Date(d + "T12:00:00Z").getUTCDay() + 6) % 7));
const dayName = (d: string, o: Intl.DateTimeFormatOptions) => fmt(d + "T12:00:00Z", "UTC", o);

export default async function Calendar({ searchParams }: { searchParams: Promise<Sp> }) {
  const sp = await searchParams;
  const s = await getSettings();
  const today = localDate(new Date(), s.tz);
  const boards = must(await db.from("boards").select("id, name").order("name")) as { id: string; name: string }[];
  const week = sp.view === "week";
  const board = boards.some((b) => b.id === sp.board) ? sp.board! : "";
  const status = ["scheduled", "published", "failed"].includes(sp.status ?? "") ? sp.status! : "";

  // The period on screen: a month grid (whole weeks around the month) or one week from Monday
  const month = /^\d{4}-\d{2}$/.test(sp.m ?? "") ? sp.m! : DATE.test(sp.w ?? "") ? sp.w!.slice(0, 7) : DATE.test(sp.day ?? "") ? sp.day!.slice(0, 7) : today.slice(0, 7);
  const first = `${month}-01`;
  const wStart = monday(DATE.test(sp.w ?? "") ? sp.w! : DATE.test(sp.day ?? "") ? sp.day! : sp.m ? first : today);
  const gridStart = week ? wStart : monday(first);
  const inMonthDays = Number(addDays(addDays(first, 32).slice(0, 7) + "-01", -1).slice(8));
  const days = week ? Array.from({ length: 7 }, (_, i) => addDays(wStart, i))
    : Array.from({ length: Math.ceil((dayDiff(gridStart, first) + inMonthDays) / 7) * 7 }, (_, i) => addDays(gridStart, i));
  const inPeriod = (d: string) => (week ? true : d.startsWith(month));

  const rows = must(await db.from("schedules").select(ITEM_SEL)
    .gte("publish_at", zonedToUtc(days[0], "00:00", s.tz).toISOString())
    .lt("publish_at", zonedToUtc(addDays(days[days.length - 1], 1), "00:00", s.tz).toISOString())
    .order("publish_at")) as unknown as ItemRow[];
  // Waiting = drafted, with no schedule that is still going out or already out (a failed one doesn't count)
  const pinRows = must(await db.from("pins").select("id, title, updated_at, post_id, posts(title, url), schedules(status)").order("created_at", { ascending: false })) as unknown as
    { id: string; title: string; updated_at: string; post_id: string; posts: { title: string; url: string }; schedules: { status: string }[] }[];
  const waiting = pinRows.filter((p) => !p.schedules.some((x) => x.status !== "failed"));

  // Counts and gaps use every pin (the daily aim is for the whole account); filters only change what is shown
  const byDay = new Map<string, ItemRow[]>();
  for (const r of rows) { const d = localDate(new Date(r.publish_at), s.tz); byDay.set(d, [...(byDay.get(d) ?? []), r]); }
  const going = (d: string) => byDay.get(d)?.filter((r) => r.status !== "failed").length ?? 0;
  const shown = (r: ItemRow) => (!board || r.board_id === board) && (!status || r.status === status);

  const editing = rows.find((r) => r.id === sp.edit);
  const selected = editing ? localDate(new Date(editing.publish_at), s.tz) : DATE.test(sp.day ?? "") ? sp.day! : days.includes(today) && inPeriod(today) ? today : week ? wStart : first;
  const inView = rows.filter((r) => inPeriod(localDate(new Date(r.publish_at), s.tz)));
  const open = days.filter((d) => inPeriod(d) && d >= today && going(d) < s.daily_cap).length;

  const q = (o: Partial<Record<keyof Sp, string>>) => {
    const p = new URLSearchParams();
    const all = { view: week ? "week" : "", ...(week ? { w: wStart } : { m: month }), board, status, ...o };
    for (const [k, v] of Object.entries(all)) if (v) p.set(k, v);
    return `/calendar?${p}`;
  };
  const back = q({ day: selected });
  const period = week ? "this week" : "this month";
  const kpis: [string, number, string, string][] = [
    ["Scheduled", inView.filter((r) => r.status === "scheduled").length, `waiting to go out ${period}`, "scheduled"],
    ["Published", inView.filter((r) => r.status === "published").length, period, "published"],
    ["Failed", inView.filter((r) => r.status === "failed").length, "need attention", inView.some((r) => r.status === "failed") ? "failed" : ""],
    ["Open days", open, `under ${s.daily_cap} a day`, open ? "draft" : ""],
  ];
  const title = week
    ? `${dayName(days[0], { day: "numeric", month: "short" })} – ${dayName(days[6], { day: "numeric", month: "short", year: "numeric" })}`
    : dayName(first, { month: "long", year: "numeric" });
  const prev = week ? q({ w: addDays(wStart, -7) }) : q({ m: addDays(first, -1).slice(0, 7) });
  const next = week ? q({ w: addDays(wStart, 7) }) : q({ m: addDays(first, 32).slice(0, 7) });
  const base = Object.fromEntries(new URL(back, "http://x").searchParams);

  return (
    <>
      <div className="head">
        <div>
          <h1>Calendar</h1>
          <p className="sub">See when pins go out and move them · all times in {s.tz}</p>
        </div>
      </div>
      <Flash sp={sp} />
      <section className="kpis" aria-label={week ? "This week" : "This month"}>
        {kpis.map(([l, v, n, c]) => <div key={l} className={`kpi ${c}`}><span className="label">{l}</span><span className="v">{v}</span><span className="n">{n}</span></div>)}
      </section>

      <CalendarGrid view={week ? "week" : "month"} today={today} nowHm={hm(new Date().toISOString(), s.tz)} slots={s.slots} back={back} boards={boards} openId={editing?.id}
        draftCount={waiting.length} drafts={waiting.slice(0, 40).map((p) => ({ id: p.id, src: pinImagePath(p), title: p.title, postId: p.post_id, postTitle: p.posts.title, url: p.posts.url }))}
        selectedLabel={dayName(selected, { weekday: "long", day: "numeric", month: "long" })}
        header={
          <div className="stack" style={{ gap: 12, marginBottom: 16 }}>
            <div className="card-head">
              <h2 id="month-h" style={{ fontSize: 22 }}>{title}</h2>
              <div className="row" style={{ gap: 6 }}>
                <nav className="tabs" aria-label="View">
                  <Link aria-current={!week ? "page" : undefined} href={q({ view: "", m: selected.slice(0, 7), w: "", day: selected })}>Month</Link>
                  <Link aria-current={week ? "page" : undefined} href={q({ view: "week", w: monday(selected), m: "", day: selected })}>Week</Link>
                </nav>
                <Link className="btn sm icon" href={prev} aria-label={week ? "Previous week" : "Previous month"}><Icon name="left" size={18} /></Link>
                <Link className="btn sm" href={q({ m: "", w: "", day: today })}>Today</Link>
                <Link className="btn sm icon" href={next} aria-label={week ? "Next week" : "Next month"}><Icon name="right" size={18} /></Link>
              </div>
            </div>
            <div className="row" style={{ gap: 8 }}>
              <FilterSelect name="board" label="Board" value={board} base={base} options={[["", "All boards"], ...boards.map((b): [string, string] => [b.id, b.name])]} />
              <FilterSelect name="status" label="Status" value={status} base={base} options={[["", "All statuses"], ["scheduled", "Scheduled"], ["published", "Published"], ["failed", "Failed"]]} />
              {board || status ? <Link className="btn sm ghost" href={q({ board: "", status: "", day: selected })}>Clear filters</Link> : null}
            </div>
          </div>
        }
        days={days.map((d) => {
          const items = (byDay.get(d) ?? []).filter(shown);
          return {
            d, href: q({ day: d }), current: d === selected, today: d === today, out: !inPeriod(d),
            under: inPeriod(d) && d >= today && going(d) < s.daily_cap,
            label: `${dayName(d, { weekday: "long", day: "numeric", month: "long" })}: ${going(d)} of ${s.daily_cap} pins`,
            name: dayName(d, { weekday: "short", day: "numeric" }),
            count: inPeriod(d) && d >= today ? `${going(d)}/${s.daily_cap}` : undefined,
            items: items.map((r) => toItem(r, s.tz)),
          };
        })} />
    </>
  );
}
