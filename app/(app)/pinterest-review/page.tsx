import Link from "next/link";
import { db, getSettings } from "@/lib/db.ts";
import { redirectUri } from "@/lib/pinterest.ts";
import { isSandbox, reviewChecks } from "@/lib/review.ts";

const USE_CASE = "Private tool for one blogger: creates and schedules pins linking to my own WordPress articles on my own account. I choose and confirm every pin before it is published.";

/** Pinterest Standard access: what the review needs, what is ready, the demo video script and what to change once approved. */
export default async function PinterestReview() {
  const apiBase = process.env.PINTEREST_API_BASE?.trim() || "https://api.pinterest.com/v5";
  const appUrl = (process.env.APP_URL ?? "").trim();
  const [s, boards, published] = await Promise.all([
    getSettings(),
    db.from("boards").select("id", { count: "exact", head: true }),
    db.from("schedules").select("id", { count: "exact", head: true }).eq("status", "published"),
  ]);
  const sandbox = isSandbox(apiBase);
  const checks = reviewChecks({
    apiBase, appUrl, appId: !!process.env.PINTEREST_APP_ID?.trim(), appSecret: !!process.env.PINTEREST_APP_SECRET?.trim(),
    envToken: !!process.env.PINTEREST_ACCESS_TOKEN?.trim(), username: s.pinterest_username, boards: boards.count ?? 0, published: published.count ?? 0,
  });
  const left = checks.filter((c) => !c.ok).length;
  const field = (label: string, value: string) => (
    <label className="field">{label}<input readOnly value={value} /></label>
  );

  return (
    <>
      <div className="head">
        <div>
          <h1>Pinterest review</h1>
          <p className="sub">What Pinterest needs to give this app Standard access, so pins reach your real account and pin results fill in.</p>
        </div>
        <span className={`tag ${sandbox ? "scheduled" : "published"}`} style={{ textTransform: "none" }}>{sandbox ? "Sandbox (Trial access)" : "Live (Standard access)"}</span>
      </div>

      <section className="card pad stack" aria-labelledby="ready-h">
        <div className="card-head">
          <h2 id="ready-h">Ready to apply?</h2>
          <span className="small muted">{left ? `${left} of ${checks.length} still to do` : "Everything is ready"}</span>
        </div>
        <div className="list">
          {checks.map((c) => (
            <div key={c.label} className="listrow" style={{ alignItems: "flex-start" }}>
              <span className={`tag ${c.ok ? "published" : "failed"}`} style={{ textTransform: "none" }}>{c.ok ? "Done" : "To do"}</span>
              <span className="grow"><strong style={{ fontWeight: 600 }}>{c.label}</strong>{c.ok ? null : <><br /><span className="small muted">{c.fix}</span></>}</span>
            </div>
          ))}
        </div>
      </section>

      <section className="card pad stack" aria-labelledby="form-h">
        <h2 id="form-h">For the application form</h2>
        {field("App name", "Boardcast Studio")}
        {field("Website", `${appUrl}/about`)}
        {field("Privacy policy", `${appUrl}/privacy`)}
        {field("Redirect URI (must match exactly)", redirectUri())}
        <label className="field">Use case<textarea readOnly rows={3} value={USE_CASE} /></label>
        <p className="small muted">The app name and logo can’t use “Pin” or “Pinterest” or Pinterest’s marks.</p>
      </section>

      <section className="card pad stack" aria-labelledby="video-h">
        <h2 id="video-h">Demo video, in this order</h2>
        <p className="small muted">Record it in {sandbox ? "the sandbox, as the app is now" : "the sandbox (set PINTEREST_API_BASE back to the sandbox while recording)"}. Show every step on screen; Pinterest rejects videos that skip any of them.</p>
        <ol className="stack" style={{ gap: 8, paddingLeft: 20, margin: 0 }}>
          <li>Log in to Boardcast Studio.</li>
          <li><Link href="/settings">Settings</Link> → Connect Pinterest, and show Pinterest’s consent screen before you allow it.</li>
          <li>Open <Link href="/posts">Posts and pins</Link>, pick an article and open its pins.</li>
          <li>Edit one pin in Studio (words or photo) so the change is visible.</li>
          <li>Choose the pins, boards and times, and press Add to schedule.</li>
          <li>Show the pin going out (open it on the Calendar and press Publish now, or wait for its time) and open it on Pinterest.</li>
          <li>Show it listed in <Link href="/history">History</Link>.</li>
          <li>Finish in <Link href="/settings">Settings</Link> with Disconnect and delete Pinterest data.</li>
        </ol>
      </section>

      <section className="card pad stack" aria-labelledby="after-h">
        <h2 id="after-h">Once Pinterest approves</h2>
        <ol className="stack" style={{ gap: 8, paddingLeft: 20, margin: 0 }}>
          <li>In Vercel, delete PINTEREST_API_BASE (or set it to https://api.pinterest.com/v5) and delete PINTEREST_ACCESS_TOKEN, then redeploy.</li>
          <li><Link href="/settings">Settings</Link> → Connect Pinterest again: sandbox logins don’t work on the live API.</li>
          <li><Link href="/boards">Boards</Link> → Sync boards from Pinterest, and map your categories to your real boards.</li>
          <li>Sandbox boards and pins don’t carry over: pins scheduled on sandbox boards need a real board before they go out.</li>
        </ol>
        <p className="small muted">From then on, views, saves and clicks fill in on History within a day, and Settings can suggest posting times from them.</p>
      </section>
    </>
  );
}
