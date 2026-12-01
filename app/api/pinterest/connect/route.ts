import { cookies } from "next/headers";
import { authorizeUrl } from "@/lib/pinterest.ts";

export async function GET() {
  const state = crypto.randomUUID();
  (await cookies()).set("pin_oauth_state", state, { httpOnly: true, secure: true, sameSite: "lax", path: "/", maxAge: 600 });
  return Response.redirect(authorizeUrl(state));
}
