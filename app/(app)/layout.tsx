import Link from "next/link";
import { Submit } from "@/components/Submit.tsx";
import { Nav } from "@/components/Nav.tsx";
import { Search } from "@/components/Search.tsx";
import { Mark } from "@/components/Mark.tsx";
import { Icon } from "@/components/Icon.tsx";
import { allRows, db, getSettings, must } from "@/lib/db.ts";
import { logout } from "@/app/actions.ts";

export const dynamic = "force-dynamic";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const [s, pins] = await Promise.all([getSettings(), allRows((from, to) => db.from("pins").select("id, schedules(status)").order("id").range(from, to))]);
  const review = (must(pins) as { schedules: { status: string }[] }[]).filter((p) => !p.schedules.some((x) => x.status !== "failed")).length;
  return (
    <div className="shell">
      <aside className="side">
        <Link href="/" className="brand"><Mark />Boardcast Studio</Link>
        <Link href="/create" className="btn primary create"><Icon name="plus" />Create pins</Link>
        <Nav review={review} />
        <div className="foot">
          {s.autopilot ? <p className="note"><strong>Auto-draft is on.</strong> New blog posts get {s.pins_per_post} draft pins, waiting for you.</p> : null}
          <a className="small muted" href="/privacy" style={{ padding: "0 12px" }}>Privacy policy</a>
        </div>
      </aside>
      <div className="content">
        <header className="top">
          <Search />
          <div className="end">
            <span className="chip line hide-s" title="All times are shown in this timezone"><Icon name="clock" size={16} />{s.tz}</span>
            {s.pinterest_username
              ? <Link className="chip line" href="/settings"><span className="dot" />@{s.pinterest_username}</Link>
              : <Link className="chip line" href="/settings"><span className="dot off" />Connect Pinterest</Link>}
            <form action={logout}><Submit className="btn ghost sm icon" aria-label="Log out" title="Log out"><Icon name="logout" /></Submit></form>
          </div>
        </header>
        <main className="main">{children}</main>
      </div>
    </div>
  );
}
