import { getSettings } from "@/lib/db.ts";
import { Submit } from "@/components/Submit.tsx";
import { fmt } from "@/lib/time.ts";
import { Flash } from "@/components/Flash.tsx";
import { disconnectPinterest, saveSettings, syncPinterestBoards } from "@/app/actions.ts";

export default async function Settings({ searchParams }: { searchParams: Promise<{ error?: string; ok?: string }> }) {
  const sp = await searchParams;
  const s = await getSettings();
  return (
    <>
      <h1>Settings</h1>
      <Flash sp={sp} />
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
      <form action={saveSettings} className="card pad stack">
        <h2 style={{ fontSize: 16 }}>Schedule</h2>
        <div className="row" style={{ alignItems: "flex-end" }}>
          <label className="field">Timezone<input name="tz" defaultValue={s.tz} required /></label>
          <label className="field grow">Times of day (comma-separated)<input name="slots" defaultValue={s.slots.join(", ")} required /></label>
        </div>
        <div className="row" style={{ alignItems: "flex-end" }}>
          <label className="field">Max pins a day<input name="daily_cap" type="number" min={1} max={50} defaultValue={s.daily_cap} /></label>
          <label className="field">Days between pins of one post<input name="min_gap_days" type="number" min={0} max={60} defaultValue={s.min_gap_days} /></label>
          <label className="field">Pins per post<input name="pins_per_post" type="number" min={1} max={10} defaultValue={s.pins_per_post} /></label>
        </div>
        <label className="box check"><input type="checkbox" name="autopilot" defaultChecked={s.autopilot} />Auto-draft: when a new WordPress post is published, draft its pins for me to review. Nothing is published until I schedule it.</label>
        <h2 style={{ fontSize: 16, marginTop: 8 }}>Brand colours</h2>
        <label className="field">Colours offered on every pin (hex, comma-separated, up to 12)
          <input name="brand_colors" defaultValue={(s.brand_colors ?? []).join(", ")} placeholder="#1f5f63, #b8336a, #f4f1ec" />
        </label>
        <h2 style={{ fontSize: 16, marginTop: 8 }}>Writing voice for Gemini</h2>
        <label className="field">Tone, language and words to avoid<textarea name="voice" rows={3} maxLength={1000} defaultValue={s.voice} /></label>
        <div><Submit className="btn primary">Save settings</Submit></div>
      </form>
      <section className="card pad stack" style={{ gap: 6 }} aria-label="Connections">
        <h2 style={{ fontSize: 16 }}>Connections</h2>
        <span>WordPress: {process.env.WP_URL ?? "not set (WP_URL)"} · last synced {s.wp_last_sync ? fmt(s.wp_last_sync, s.tz) : "never"}</span>
        <span>Gemini: {process.env.GEMINI_API_KEY ? `key set · model ${process.env.GEMINI_MODEL ?? "gemini-3.5-flash-lite"}` : "no key (GEMINI_API_KEY)"}</span>
        <span className="small muted">These come from the server’s environment variables.</span>
      </section>
    </>
  );
}
