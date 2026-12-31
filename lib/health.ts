import type { Settings } from "./db.ts";

export type Issue = { level: "bad" | "warn"; text: string; href: string; action: string };
type Failure = { error: string | null };

const DAY = 86_400_000;
const AUTH = /\b40[13]\b|token|not connected|unauthori[sz]ed/i;
const LIMIT = /\b429\b|rate.?limit|too many requests/i;

/**
 * Pins due before this are overdue: a publishing run has been since (2 min margin for the run's own length), or none for a day.
 * Runs only happen at the posting times, so a pin waiting between them for the next run is not overdue.
 */
export const overdueBefore = (lastRun: string | null, now = Date.now()) =>
  new Date(Math.max(lastRun ? Date.parse(lastRun) - 2 * 60_000 : 0, now - DAY)).toISOString();

/** What is wrong with the connections, worst first. Pure: the page passes in what it read. */
export function healthIssues(s: Settings & { pinterest_refresh_expires_at?: string | null },
  o: { now: Date; envToken: boolean; wpUrl: boolean; overdue: number; recentFailures: Failure[]; fmt: (iso: string) => string }): Issue[] {
  const out: Issue[] = [];
  const now = o.now.getTime();
  const connected = o.envToken || !!s.pinterest_access_token;
  if (!connected) out.push({ level: "bad", text: "Pinterest isn’t connected, so no pin can be published.", href: "/settings", action: "Connect Pinterest" });

  if (connected && !o.envToken) {
    // With a refresh token the login renews itself until the refresh token runs out; without one it ends with the access token
    const ends = s.pinterest_refresh_token ? s.pinterest_refresh_expires_at : s.pinterest_token_expires_at;
    const left = ends ? Date.parse(ends) - now : Infinity;
    if (left < 0) out.push({ level: "bad", text: `The Pinterest login ended on ${o.fmt(ends!)}. Reconnect to keep publishing.`, href: "/settings", action: "Reconnect" });
    else if (left < 14 * DAY) out.push({ level: "warn", text: `The Pinterest login ends on ${o.fmt(ends!)}. Reconnect before then to keep publishing.`, href: "/settings", action: "Reconnect" });
  }

  const auth = o.recentFailures.find((f) => AUTH.test(f.error ?? ""));
  if (connected && auth) out.push({ level: "bad", text: `Pinterest refused a pin in the last day: “${auth.error}”. Check the connection, then retry.`, href: "/settings", action: "Check connection" });
  const limited = o.recentFailures.find((f) => LIMIT.test(f.error ?? ""));
  if (limited) out.push({ level: "warn", text: "Pinterest is limiting how many requests Boardcast Studio can make. Pins retry on their own; publish fewer at once.", href: "/history?f=failed", action: "See failed pins" });

  if (o.overdue) out.push({
    level: "bad", href: "/history", action: "See history",
    text: `${o.overdue} ${o.overdue === 1 ? "pin is" : "pins are"} overdue: the publishing job ${s.last_tick_at ? `last ran ${o.fmt(s.last_tick_at)}` : "hasn’t run"}. Check the Supabase cron jobs that call /api/cron/tick at the posting times.`,
  });
  if (s.last_tick_error) out.push({ level: "bad", text: `The last publishing run failed: “${s.last_tick_error}”.`, href: "/history", action: "See history" });

  if (o.wpUrl && (!s.wp_last_sync || now - Date.parse(s.wp_last_sync) > 8 * 3_600_000))
    out.push({ level: "warn", text: `Your blog hasn’t synced ${s.wp_last_sync ? `since ${o.fmt(s.wp_last_sync)}` : "yet"}: new posts won’t show up.`, href: "/posts", action: "Sync now" });

  return out.sort((a, b) => (a.level === b.level ? 0 : a.level === "bad" ? -1 : 1));
}
