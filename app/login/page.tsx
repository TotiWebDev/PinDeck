import { Mark } from "@/components/Mark.tsx";
import { Submit } from "@/components/Submit.tsx";
import { login } from "@/app/actions.ts";

export default async function Login({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const sp = await searchParams;
  return (
    <main style={{ minHeight: "100vh", display: "grid", placeItems: "center", padding: 16 }}>
      <form action={login} className="card pad stack" style={{ width: "100%", maxWidth: 360 }}>
        <span className="brand"><Mark />Boardcast</span>
        <h1 style={{ fontSize: 24 }}>Log in</h1>
        {sp.error ? <p role="alert" className="notice" style={{ margin: 0 }}>{sp.error === "setup" ? "Login isn’t set up: add APP_USERNAME and APP_PASSWORD in Vercel, then redeploy." : "Wrong username or password."}</p> : null}
        <label className="field">Username or email<input type="text" name="username" required autoFocus autoComplete="username" autoCapitalize="none" spellCheck={false} /></label>
        <label className="field">Password<input type="password" name="password" required autoComplete="current-password" /></label>
        <Submit className="btn primary">Log in</Submit>
        <span className="small muted"><a href="/about">About</a> · <a href="/privacy">Privacy policy</a></span>
      </form>
    </main>
  );
}
