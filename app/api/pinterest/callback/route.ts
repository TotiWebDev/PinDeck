import { cookies } from "next/headers";
import { COOKIE, isValidSession } from "@/lib/auth.ts";
import { boardsSynced, exchangeCode, fetchUsername, syncBoards } from "@/lib/pinterest.ts";

export async function GET(req: Request) {
  const url = new URL(req.url);
  const jar = await cookies();
  // Answer here instead of redirecting to /login, and never store a token for someone who isn't logged in
  if (!(await isValidSession(jar.get(COOKIE)?.value))) return new Response("Log in to Boardcast Studio, then connect Pinterest from Settings.", { status: 401 });
  const expected = jar.get("pin_oauth_state")?.value;
  jar.delete("pin_oauth_state");
  const back = (q: string) => Response.redirect(`${process.env.APP_URL}/settings?${q}`);
  if (!expected || url.searchParams.get("state") !== expected) return back("error=" + encodeURIComponent("Pinterest login expired or was tampered with; try again."));
  const code = url.searchParams.get("code");
  if (!code) return back("error=" + encodeURIComponent(url.searchParams.get("error_description") ?? "Pinterest did not grant access."));
  try {
    await exchangeCode(code);
    const user = await fetchUsername();
    const n = await syncBoards();
    return back("ok=" + encodeURIComponent(`Connected as @${user}. ${boardsSynced(n)}`));
  } catch (e) {
    return back("error=" + encodeURIComponent(e instanceof Error ? e.message : String(e)));
  }
}
