import { cookies } from "next/headers";
import { exchangeCode, fetchUsername, syncBoards } from "@/lib/pinterest.ts";

export async function GET(req: Request) {
  const url = new URL(req.url);
  const jar = await cookies();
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
    return back("ok=" + encodeURIComponent(`Connected as @${user}; ${n} boards synced.`));
  } catch (e) {
    return back("error=" + encodeURIComponent(e instanceof Error ? e.message : String(e)));
  }
}
