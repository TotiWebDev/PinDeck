import { cookies } from "next/headers";
import { ColorList, TimeList } from "./Fields.tsx";
import { getSettings } from "@/lib/db.ts";
import { accounts, COOKIE, currentLogin } from "@/lib/auth.ts";
import { Submit } from "@/components/Submit.tsx";
import { fmt } from "@/lib/time.ts";
import { Flash } from "@/components/Flash.tsx";
import { addLogin, changeEmail, changePassword, disconnectPinterest, removeLogin, saveSettings, syncPinterestBoards, testAlert, useBestTimes } from "@/app/actions.ts";
import { byTime, measuredPins } from "@/lib/pipeline.ts";
import { bestTimes } from "@/lib/results.ts";

export default async function Settings({ searchParams }: { searchParams: Promise<{ error?: string; ok?: string }> }) {
  const sp = await searchParams;
  const [s, me, people, measured] = await Promise.all([getSettings(), currentLogin((await cookies()).get(COOKIE)?.value), accounts(), measuredPins()]);
  const times = byTime(measured, s.tz, 1);
  const suggest = bestTimes(byTime(measured, s.tz), s.slots.length);
  const current = <label className="field">Your current password<input type="password" name="current" required autoComplete="current-password" /></label>;
  return (
    <>
      <h1>Settings</h1>
      <Flash sp={sp} />
      <section className="card pad stack" id="account" aria-labelledby="account-h">
        <div className="stack" style={{ gap: 4 }}>
          <h2 id="account-h" style={{ fontSize: 16 }}>Account</h2>
          <span>Signed in as <strong>{me?.email}</strong>.</span>
          {me?.id === "env" ? <span className="small muted">This login comes from Vercel (APP_USERNAME and APP_PASSWORD). Once you change it here or add someone, logins are kept in Boardcast Studio and the Vercel one stops working.</span> : null}
        </div>
        <div className="grid2" style={{ alignItems: "start" }}>
          <form action={changeEmail} className="box stack" style={{ gap: 12 }}>
            <h3>Change email</h3>
            <label className="field">New email<input type="email" name="email" required autoComplete="email" /></label>
            {current}
            <div><Submit className="btn sm dark" pending="Saving…">Change email</Submit></div>
          </form>
          <form action={changePassword} className="box stack" style={{ gap: 12 }}>
            <h3>Change password</h3>
            {current}
            <label className="field">New password <span className="hint">at least 10 characters</span><input type="password" name="password" required minLength={10} autoComplete="new-password" /></label>
            <label className="field">New password again<input type="password" name="repeat" required minLength={10} autoComplete="new-password" /></label>
            <div><Submit className="btn sm dark" pending="Saving…">Change password</Submit></div>
          </form>
        </div>

        <h3 style={{ marginTop: 8 }}>People with access</h3>
        <span className="small muted">Everyone here logs in to the same account and sees the same blog, boards, pins and schedule.</span>
        <div className="list">
          {people.map((l) => (
            <div key={l.id} className="listrow">
              <span className="grow"><strong>{l.email}</strong>{l.id === me?.id ? <span className="chip accent" style={{ marginLeft: 8 }}>You</span> : null}</span>
              {l.id !== me?.id ? (
                <form action={removeLogin}><input type="hidden" name="login_id" value={l.id} /><Submit className="btn sm danger" pending="Removing…" aria-label={`Remove ${l.email}`}>Remove</Submit></form>
              ) : null}
            </div>
          ))}
        </div>
        <form action={addLogin} className="box stack" style={{ gap: 12 }}>
          <h3>Add someone</h3>
          <div className="grid2">
            <label className="field">Their email<input type="email" name="email" required autoComplete="off" /></label>
            <label className="field">A password for them <span className="hint">at least 10 characters</span><input type="password" name="password" required minLength={10} autoComplete="new-password" /></label>
          </div>
          {current}
          <span className="small muted">Boardcast Studio doesn’t send emails: give them the password yourself. They can change it here once they log in.</span>
          <div><Submit className="btn sm primary" pending="Adding…">Add login</Submit></div>
        </form>
      </section>
      <section className="card pad stack" aria-label="Pinterest">
        <h2 style={{ fontSize: 16 }}>Pinterest</h2>
        {s.pinterest_username
          ? <span>Connected as <strong>@{s.pinterest_username}</strong>{s.pinterest_token_expires_at ? ` · token renews automatically (current one valid until ${fmt(s.pinterest_token_expires_at, s.tz)})` : ""}.</span>
          : <span className="muted">Not connected.</span>}
        {process.env.PINTEREST_ACCESS_TOKEN
          ? <form action={syncPinterestBoards} className="row"><Submit pending="Checking…" className="btn primary">Check connection</Submit><span className="small muted">Using the token saved in Vercel (PINTEREST_ACCESS_TOKEN). This also syncs your boards.</span></form>
          : <div><a className="btn primary" href="/api/pinterest/connect">{s.pinterest_username ? "Reconnect" : "Connect Pinterest"}</a></div>}
        {s.pinterest_username ? (
          <form action={disconnectPinterest} className="row">
            <Submit pending="Disconnecting…" className="btn danger">Disconnect and delete Pinterest data</Submit>
            <span className="small muted">Deletes the token, your boards, all scheduled pins and the publishing history from Boardcast Studio. Your drafted pins stay.</span>
          </form>
        ) : null}
        <span className="small muted">Publishing to {process.env.PINTEREST_API_BASE?.includes("sandbox") ? "the Pinterest sandbox (Trial access: pins are visible only to you)" : "Pinterest"}.</span>
      </section>
      <section className="card pad stack" aria-labelledby="times-h" style={{ gap: 10 }}>
        <div className="card-head"><h2 id="times-h" style={{ fontSize: 16 }}>Posting times from your results</h2><span className="small muted">visits to your blog per pin, by the time it went out</span></div>
        {times.length ? (
          <>
            <div className="works" style={{ gridTemplateColumns: "minmax(0, 420px)" }}><div>
              {times.slice(0, 8).map((g, i) => (
                <div key={g.label} className={`work-row${i ? "" : " lead"}`}>
                  <span className="grow">{g.label} <span className="small muted">· {g.pins} pins{s.slots.includes(g.label) ? " · one of your times" : ""}</span></span>
                  <span className="num">{g.perPin.toFixed(1)}</span>
                  <span className="work-bar" style={{ width: `${times[0].perPin ? (g.perPin / times[0].perPin) * 100 : 0}%` }} />
                </div>
              ))}
            </div></div>
            {suggest.length && suggest.join() !== [...s.slots].sort().join()
              ? <form action={useBestTimes} className="row"><span>Your best {suggest.length}: <strong>{suggest.join(", ")}</strong></span><Submit className="btn sm primary" pending="Saving…">Use these times</Submit></form>
              : <p className="small muted">{suggest.length ? "Your daily times are already your best ones." : `To compare times, pins need to go out at more than ${s.slots.length} different times, with 3 measured pins each. Pick a new time for a few pins from the calendar to test it.`}</p>}
          </>
        ) : <p className="small muted">Once Pinterest sends figures for your pins (History → Pin results), this ranks your posting times and offers the best ones.</p>}
      </section>
      <form action={saveSettings} className="card pad stack">
        <h2 style={{ fontSize: 16 }}>Schedule</h2>
        <div className="row" style={{ alignItems: "flex-end" }}>
          <label className="field">Timezone<input name="tz" list="timezones" defaultValue={s.tz} required /></label>
          <datalist id="timezones">{Intl.supportedValuesOf("timeZone").map((z) => <option key={z} value={z} />)}</datalist>
        </div>
        <div className="row">
          <TimeList name="slots" initial={s.slots} />
        </div>
        <div className="row" style={{ alignItems: "flex-end" }}>
          <label className="field">Max pins a day<input name="daily_cap" type="number" min={1} max={50} defaultValue={s.daily_cap} /></label>
          <label className="field">Days between pins of one post<input name="min_gap_days" type="number" min={0} max={60} defaultValue={s.min_gap_days} /></label>
          <label className="field">Days before a board repeats an article (0 = never)<input name="board_repeat_days" type="number" min={0} max={365} defaultValue={s.board_repeat_days ?? 30} /></label>
          <label className="field">Pins per post<input name="pins_per_post" type="number" min={1} max={10} defaultValue={s.pins_per_post} /></label>
        </div>
        <label className="box check"><input type="checkbox" name="autopilot" defaultChecked={s.autopilot} />Auto-draft: when a new WordPress post is published, draft its pins for me to review. Nothing is published until I schedule it.</label>
        <h2 style={{ fontSize: 16, marginTop: 8 }}>Brand colours</h2>
        <ColorList name="brand_colors" initial={s.brand_colors ?? []} />
        <h2 style={{ fontSize: 16, marginTop: 8 }}>Writing voice for Gemini</h2>
        <label className="field">Tone, language and words to avoid<textarea name="voice" rows={3} maxLength={1000} defaultValue={s.voice} /></label>
        <div><Submit className="btn primary">Save settings</Submit></div>
      </form>
      <section className="card pad stack" style={{ gap: 6 }} aria-label="Connections">
        <h2 style={{ fontSize: 16 }}>Connections</h2>
        <span>WordPress: {process.env.WP_URL ?? "not set (WP_URL)"} · last synced {s.wp_last_sync ? fmt(s.wp_last_sync, s.tz) : "never"}</span>
        <span>Gemini: {process.env.GEMINI_API_KEY ? `key set · model ${process.env.GEMINI_MODEL ?? "gemini-3.5-flash-lite"}` : "no key (GEMINI_API_KEY)"}</span>
        <span>Failure alerts: {process.env.RESEND_API_KEY ? `email to ${process.env.ALERT_EMAIL || people[0]?.email || "the first saved login"} when a pin fails after its retries or the publishing job fails` : "off (set RESEND_API_KEY, and optionally ALERT_EMAIL and ALERT_FROM)"}</span>
        {process.env.RESEND_API_KEY ? <form action={testAlert}><Submit className="btn sm" pending="Sending…">Send a test alert</Submit></form> : null}
        <span className="small muted">These come from the server’s environment variables.</span>
      </section>
    </>
  );
}
