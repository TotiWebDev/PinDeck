import { safeEqual } from "@/lib/auth.ts";
import { tick } from "@/lib/pipeline.ts";
import { db, getSettings } from "@/lib/db.ts";
import { sendAlert } from "@/lib/alert.ts";

export const runtime = "nodejs";
export const maxDuration = 60;

// Called by Supabase pg_cron a minute after each posting slot and at 03:00 UTC (supabase/cron.sql), with header "Authorization: Bearer <CRON_SECRET>" (Supabase pg_cron, Vercel Cron or any pinger).
export async function GET(req: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret || !safeEqual(req.headers.get("authorization") ?? "", `Bearer ${secret}`)) return new Response("Unauthorized", { status: 401 });
  // Each run is recorded for the health banner; errors are ignored while migration 0011 has not run
  try {
    const r = await tick();
    await db.from("settings").update({ last_tick_at: new Date().toISOString(), last_tick_error: null }).eq("id", 1);
    return Response.json(r);
  } catch (e) {
    const error = e instanceof Error ? e.message : String(e);
    const before = (await getSettings().catch(() => null)) as { last_tick_error?: string | null } | null;
    await db.from("settings").update({ last_tick_at: new Date().toISOString(), last_tick_error: error }).eq("id", 1);
    // One email when the job starts failing (or fails differently), not one every run
    if (before && before.last_tick_error !== error) await sendAlert("the publishing job failed", `The job that publishes pins and syncs your blog failed:\n\n${error}\n\nIt runs again at the next posting time. ${process.env.APP_URL ?? ""}`);
    return Response.json({ error }, { status: 500 });
  }
}
export const POST = GET;
