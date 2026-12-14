import type { Metadata } from "next";
import "../site.css";
import Link from "next/link";
import { Submit } from "@/components/Submit.tsx";
import { Mark } from "@/components/Mark.tsx";
import { Wall } from "@/components/site.tsx";
import { login } from "@/app/actions.ts";

export const metadata: Metadata = { title: "Log in · Boardcast Studio" };

export default async function Login({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const sp = await searchParams;
  return (
    <div className="site">
      <main className="gate">
        <div className="tile shot" style={{ padding: 0 }}><Wall /></div>
        <div className="right">
          <form action={login} className="tile">
            <Link href="/about" className="brandline"><Mark />Boardcast Studio</Link>
            <div>
              <h1>Welcome back</h1>
              <p className="small" style={{ color: "var(--soft)", marginTop: 8 }}>Pins for one blog, scheduled by its owner.</p>
            </div>
            {sp.error ? <p role="alert" className="alert">{sp.error === "setup" ? "Login isn’t set up: add APP_USERNAME and APP_PASSWORD in Vercel, then redeploy. Once you’re in, manage logins in Settings → Account." : "Wrong username or password."}</p> : null}
            <label>Username or email<input type="text" name="username" required autoFocus autoComplete="username" autoCapitalize="none" spellCheck={false} /></label>
            <label>Password<input type="password" name="password" required autoComplete="current-password" /></label>
            <Submit>Log in</Submit>
            <p className="small" style={{ color: "var(--soft)", textAlign: "center" }}>
              Not the owner? Boardcast Studio is a private tool. <Link className="text-link" href="/about">What it does</Link> · <Link className="text-link" href="/privacy">Privacy</Link>
            </p>
          </form>
        </div>
      </main>
    </div>
  );
}
