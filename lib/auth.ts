// Single-user session: the cookie is an HMAC of the password, so changing APP_PASSWORD or SESSION_SECRET logs every browser out.
export const COOKIE = "bc_session";

async function hmac(text: string): Promise<string> {
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(process.env.SESSION_SECRET ?? ""), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const sig = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(text));
  return Buffer.from(sig).toString("base64url");
}

export const sessionToken = () => hmac(`boardcast-session-v1:${process.env.APP_PASSWORD ?? ""}`);

export async function isValidSession(value: string | undefined): Promise<boolean> {
  if (!value || !process.env.SESSION_SECRET || !process.env.APP_PASSWORD) return false;
  return safeEqual(value, await sessionToken());
}

export function safeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}
