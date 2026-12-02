"use client";

export default function AppError({ reset }: { error: Error; reset: () => void }) {
  return (
    <div className="card pad stack" role="alert" style={{ maxWidth: 520, margin: "64px auto" }}>
      <h1 style={{ fontSize: 24 }}>Something went wrong</h1>
      <p style={{ margin: 0 }}>Open <a href="/api/health">the setup check</a> to see which setting or database step is missing.</p>
      <div><button className="btn" onClick={reset}>Try again</button></div>
    </div>
  );
}
