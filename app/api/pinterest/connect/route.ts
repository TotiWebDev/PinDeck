import { cookies } from "next/headers";
import { authorizeUrl } from "@/lib/pinterest.ts";

export async function GET() {
  if (!process.env.PINTEREST_APP_ID || !process.env.PINTEREST_APP_SECRET) {
    const msg = "Connect needs PINTEREST_APP_ID and PINTEREST_APP_SECRET in Vercel. With a sandbox token, use “Check connection” instead.";
    return Response.redirect(`${process.env.APP_URL}/settings?error=${encodeURIComponent(msg)}`);
  }
  const state = crypto.randomUUID();
  (await cookies()).set("pin_oauth_state", state, { httpOnly: true, secure: true, sameSite: "lax", path: "/", maxAge: 600 });
  return Response.redirect(authorizeUrl(state));
}
