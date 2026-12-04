import { db } from "@/lib/db.ts";

// Setup check (login required): which settings are missing and whether the database answers. Never returns secret values.
export async function GET() {
  const names = ["APP_URL", "APP_USERNAME", "APP_PASSWORD", "SESSION_SECRET", "CRON_SECRET", "SUPABASE_URL", "SUPABASE_SERVICE_ROLE_KEY", "WP_URL", "GEMINI_API_KEY", "PINTEREST_APP_ID", "PINTEREST_APP_SECRET"];
  const missing = names.filter((n) => !process.env[n]);
  let database = "ok";
  try {
    const { error } = await db.from("settings").select("id").eq("id", 1).single();
    if (error) database = error.message;
  } catch (e) {
    database = e instanceof Error ? e.message : String(e);
  }
  return Response.json({ missing, database, supabase: process.env.SUPABASE_URL ?? null });
}
