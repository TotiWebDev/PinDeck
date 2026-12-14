import { randomBytes, scrypt as scryptCb, timingSafeEqual } from "node:crypto";
import { promisify } from "node:util";
import { db } from "./db.ts";

// Logins live in the `logins` table (Settings → Account). Until the first one is saved, APP_USERNAME / APP_PASSWORD log in.
export const COOKIE = "bc_session";
export type Login = { id: string; email: string; password_hash: string; created_at?: string };

async function hmac(text: string): Promise<string> {
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(process.env.SESSION_SECRET ?? ""), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const sig = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(text));
  return Buffer.from(sig).toString("base64url");
}

// Usernames and emails are matched case-insensitively
export const normUser = (u: string) => u.trim().toLowerCase();

const scrypt = promisify(scryptCb) as (pw: string, salt: Buffer, len: number) => Promise<Buffer>;

export async function hashPassword(pw: string): Promise<string> {
  const salt = randomBytes(16);
  return `scrypt$${salt.toString("base64url")}$${(await scrypt(pw, salt, 32)).toString("base64url")}`;
}

export async function verifyPassword(pw: string, stored: string): Promise<boolean> {
  const [kind, salt, hash] = stored.split("$");
  if (kind !== "scrypt" || !salt || !hash) return false;
  const got = await scrypt(pw, Buffer.from(salt, "base64url"), 32), want = Buffer.from(hash, "base64url");
  return got.length === want.length && timingSafeEqual(got, want);
}

/** A session names its login and signs that login's email and password hash, so a new email or password, or removing the login, ends its sessions. */
export const sessionToken = async (l: Login) => `${l.id}.${await hmac(`boardcast-session-v3:${l.id}:${l.email}:${l.password_hash}`)}`;

/** The Vercel login (password kept as is, never stored); only used while no login is saved. */
function envLogin(): Login | null {
  const email = normUser(process.env.APP_USERNAME ?? ""), pw = process.env.APP_PASSWORD ?? "";
  return email && pw ? { id: "env", email, password_hash: pw } : null;
}

// shortcut: logins are cached per server instance for 30 s, so a removed login or an old password can keep working
// up to 30 s on another instance; drop the cache (always read fresh) if that ever matters
let cache: { at: number; rows: Login[] } | undefined;
export const forgetLogins = () => { cache = undefined; };

/** Saved logins, else the Vercel one. Fails closed on database errors, except while migration 0007 has not run. */
export async function accounts(fresh = false): Promise<Login[]> {
  if (fresh || !cache || Date.now() - cache.at > 30_000) {
    const r = await db.from("logins").select("*").order("created_at");
    if (r.error && !/logins/.test(r.error.message)) throw new Error(r.error.message);
    cache = { at: Date.now(), rows: (r.data ?? []) as Login[] };
  }
  const env = envLogin();
  return cache.rows.length ? cache.rows : env ? [env] : [];
}

export async function currentLogin(value: string | undefined): Promise<Login | null> {
  if (!value || !process.env.SESSION_SECRET) return null;
  const l = (await accounts()).find((x) => x.id === value.split(".")[0]);
  return l && safeEqual(value, await sessionToken(l)) ? l : null;
}

export const isValidSession = async (value: string | undefined) => !!(await currentLogin(value));

/** Checks the password the same slow way whether or not the email exists, so timing doesn't reveal which logins exist. */
export async function passwordOk(l: Login | undefined, password: string): Promise<boolean> {
  if (!l) { await hashPassword(password); return false; }
  return l.id === "env" ? safeEqual(password, l.password_hash) : verifyPassword(password, l.password_hash);
}

export async function checkLogin(email: string, password: string): Promise<Login | null> {
  const l = (await accounts(true)).find((x) => x.email === normUser(email));
  return (await passwordOk(l, password)) ? l! : null;
}

export function safeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}
