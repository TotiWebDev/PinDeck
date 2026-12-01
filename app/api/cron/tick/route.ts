import { safeEqual } from "@/lib/auth.ts";
import { tick } from "@/lib/pipeline.ts";

export const runtime = "nodejs";
export const maxDuration = 60;

// Call every 5 minutes with header "Authorization: Bearer <CRON_SECRET>" (Supabase pg_cron, Vercel Cron or any pinger).
export async function GET(req: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret || !safeEqual(req.headers.get("authorization") ?? "", `Bearer ${secret}`)) return new Response("Unauthorized", { status: 401 });
  try {
    return Response.json(await tick());
  } catch (e) {
    return Response.json({ error: e instanceof Error ? e.message : String(e) }, { status: 500 });
  }
}
export const POST = GET;
