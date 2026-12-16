import { db } from "./db.ts";

export type FailedPin = { title: string; board: string; error: string };

/** The failure email, kept pure so it can be tested. */
export function failureEmail(pins: FailedPin[], appUrl = "") {
  const n = pins.length;
  return {
    subject: `${n} ${n === 1 ? "pin" : "pins"} could not be published`,
    text: [
      `Boardcast Studio could not publish ${n === 1 ? "this pin" : `these ${n} pins`} after retrying:`, "",
      ...pins.map((p) => `• ${p.title} (board: ${p.board})\n  ${p.error}`), "",
      `Retry or fix them: ${appUrl}/history?f=failed`,
    ].join("\n"),
  };
}

/** Sends an alert email with Resend (RESEND_API_KEY) to ALERT_EMAIL, else the first saved login. Never throws: an alert must not break publishing. */
export async function sendAlert(subject: string, text: string): Promise<{ sent: boolean; why?: string }> {
  const key = process.env.RESEND_API_KEY;
  if (!key) return { sent: false, why: "RESEND_API_KEY is not set" };
  try {
    const to = process.env.ALERT_EMAIL || (await db.from("logins").select("email").order("created_at").limit(1)).data?.[0]?.email;
    if (!to) return { sent: false, why: "no ALERT_EMAIL and no saved login" };
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
      body: JSON.stringify({ from: process.env.ALERT_FROM || "Boardcast Studio <onboarding@resend.dev>", to: [to], subject: `Boardcast Studio: ${subject}`, text }),
    });
    if (!res.ok) return { sent: false, why: `Resend ${res.status}: ${(await res.json().catch(() => ({}))).message ?? "refused"}` };
    return { sent: true };
  } catch (e) {
    return { sent: false, why: e instanceof Error ? e.message : String(e) };
  }
}
