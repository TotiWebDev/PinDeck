import Link from "next/link";
import { Submit } from "@/components/Submit.tsx";
import { Nav } from "@/components/Nav.tsx";
import { Mark } from "@/components/Mark.tsx";
import { getSettings } from "@/lib/db.ts";
import { logout } from "@/app/actions.ts";

export const dynamic = "force-dynamic";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const s = await getSettings();
  return (
    <div className="shell">
      <aside className="side">
        <Link href="/" className="brand"><Mark />Boardcast</Link>
        <Nav />
        {s.autopilot ? (
          <div className="small" style={{ marginTop: "auto", background: "var(--accent-soft)", color: "var(--accent-ink)", borderRadius: 8, padding: 12 }}>
            <strong>Auto-draft on</strong><br />New posts get {s.pins_per_post} draft pins each, waiting for your review.
          </div>
        ) : null}
      </aside>
      <div className="content">
        <header className="top">
          <form action="/posts" style={{ flex: 1, maxWidth: 420 }}>
            <input name="q" type="search" aria-label="Search posts" placeholder="Search posts" style={{ width: "100%" }} />
          </form>
          <div className="row" style={{ marginLeft: "auto", borderLeft: "1px solid var(--rule)", paddingLeft: 16, minHeight: 64 }}>
            <span>{s.pinterest_username ? `@${s.pinterest_username}` : <Link href="/settings">Connect Pinterest</Link>}</span>
            <form action={logout}><Submit className="btn ghost">Log out</Submit></form>
            <a className="small muted" href="/privacy">Privacy policy</a>
          </div>
        </header>
        <main className="main">{children}</main>
      </div>
    </div>
  );
}
