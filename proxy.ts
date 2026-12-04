import { NextResponse, type NextRequest } from "next/server";
import { COOKIE, isValidSession } from "./lib/auth.ts";

// The OAuth callback checks the session itself: Pinterest requires the redirect URI never to redirect elsewhere.
const PUBLIC = [/^\/login/, /^\/privacy/, /^\/about/, /^\/api\/cron\//, /^\/api\/pins\/[^/]+\/image/, /^\/api\/pinterest\/callback$/];

export async function proxy(req: NextRequest) {
  const path = req.nextUrl.pathname;
  if (PUBLIC.some((r) => r.test(path))) return NextResponse.next();
  if (await isValidSession(req.cookies.get(COOKIE)?.value)) return NextResponse.next();
  return NextResponse.redirect(new URL("/login", req.url));
}

export const config = { matcher: ["/((?!_next/|favicon.ico).*)"] };
