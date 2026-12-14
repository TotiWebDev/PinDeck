"use client";
import { useEffect } from "react";

// After a new deploy, a page still open from the old one calls button actions that no longer exist
// ("Failed to find Server Action"). Reloading loads the new version; only once, so a real error can't loop.
const STALE = /Server Action/i;

export default function AppError({ error }: { error: Error; reset: () => void }) {
  const stale = STALE.test(error.message);
  useEffect(() => {
    if (stale && !sessionStorage.getItem("reloaded-after-deploy")) {
      sessionStorage.setItem("reloaded-after-deploy", "1");
      location.reload();
    } else sessionStorage.removeItem("reloaded-after-deploy");
  }, [stale]);
  return (
    <div className="card pad stack" role="alert" style={{ maxWidth: 520, margin: "64px auto" }}>
      <h1 style={{ fontSize: 24 }}>{stale ? "The app was just updated" : "Something went wrong"}</h1>
      <p style={{ margin: 0 }}>
        {stale ? "Reload the page and try that again." : <>Reload the page. If it keeps happening, open <a href="/api/health">the setup check</a> to see which setting or database step is missing.</>}
      </p>
      <div><button className="btn" onClick={() => location.reload()}>Reload page</button></div>
    </div>
  );
}
