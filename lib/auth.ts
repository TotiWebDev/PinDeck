// Single-user session: the cookie is an HMAC of the username and password, so changing APP_USERNAME, APP_PASSWORD or SESSION_SECRET logs every browser out.
export const COOKIE = "bc_session";

async function hmac(text: string): Promise<string> {
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(process.env.SESSION_SECRET ?? ""), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const sig = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(text));
  return Buffer.from(sig).toString("base64url");
}

// Usernames and emails are matched case-insensitively
export const normUser = (u: string) => u.trim().toLowerCase();

export const sessionToken = () => hmac(`boardcast-session-v2:${normUser(process.env.APP_USERNAME ?? "")}:${process.env.APP_PASSWORD ?? ""}`);

/** Checks both fields every time (no early exit), so timing doesn't reveal which one was wrong. */
export function checkLogin(username: string, password: string): boolean {
  const u = normUser(process.env.APP_USERNAME ?? ""), p = process.env.APP_PASSWORD ?? "";
  if (!u || !p) return false;
  const userOk = safeEqual(normUser(username), u), passOk = safeEqual(password, p);
  return userOk && passOk;
}

export async function isValidSession(value: string | undefined): Promise<boolean> {
  if (!value || !process.env.SESSION_SECRET || !process.env.APP_USERNAME || !process.env.APP_PASSWORD) return false;
  return safeEqual(value, await sessionToken());
}

export function safeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}
