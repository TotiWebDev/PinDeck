import Link from "next/link";
import { Mark } from "@/components/Mark.tsx";

/** Shared parts of the public pages (About, Privacy, Log in). Styles in app/site.css. */

export function TopBar({ action = { href: "/login", label: "Log in" } }: { action?: { href: string; label: string } }) {
  return (
    <header className="topbar">
      <Link href="/about" className="tile logo tile-link" aria-label="Boardcast Studio, about"><span><Mark /></span></Link>
      <div className="tile ground links">
        <Link href="/about">Boardcast Studio</Link>
        <nav aria-label="Sections">
          <Link className="text-link" href="/about#how">How it works</Link>
          <Link className="text-link" href="/about#queue">Queue</Link>
          <Link className="text-link" href="/about#access">Access</Link>
          <Link className="text-link" href="/privacy">Privacy</Link>
        </nav>
      </div>
      <Link href={action.href} className="tile ink action tile-link"><span>{action.label}<Arrow size={18} /></span></Link>
    </header>
  );
}

export function Footer() {
  const blog = process.env.WP_URL?.replace(/\/$/, "");
  return (
    <footer className="foot" data-reveal>
      <div className="tile ground f-say">
        <p className="large">A private tool for one blog and one Pinterest account.</p>
        <p className="small">© {new Date().getFullYear()} Boardcast Studio. Not affiliated with or endorsed by Pinterest.</p>
      </div>
      <div className="tile ground f-nav">
        <h2 className="small" style={{ fontSize: "var(--t-body)", letterSpacing: 0, fontWeight: 600 }}>Pages</h2>
        <ul>
          <li><Link className="text-link" href="/about">About</Link></li>
          <li><Link className="text-link" href="/privacy">Privacy policy</Link></li>
          <li><Link className="text-link" href="/login">Log in</Link></li>
        </ul>
      </div>
      <div className="tile ground f-time">
        <h2 className="small" style={{ fontSize: "var(--t-body)", letterSpacing: 0, fontWeight: 600 }}>Publishing</h2>
        <p>Checks for due pins every five minutes, at the times the owner sets.</p>
      </div>
      <div className="tile ground f-mail">
        <h2 className="small" style={{ fontSize: "var(--t-body)", letterSpacing: 0, fontWeight: 600 }}>Contact</h2>
        {blog
          ? <a className="text-link large" href={blog}>{blog.replace(/^https?:\/\//, "")}</a>
          : <Link className="text-link large" href="/privacy#contact">Contact details</Link>}
      </div>
      <div className="tile ink f-word" aria-hidden="true"><span>Boardcast Studio</span></div>
      <Link href="/login" className="tile accent f-go tile-link">
        <span className="large">Owner’s way in</span>
        <Arrow size={56} />
      </Link>
    </footer>
  );
}

export function Arrow({ size }: { size: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={size > 30 ? 2 : 2.5} aria-hidden="true">
      <path d="M5 12h14M13 6l6 6-6 6" />
    </svg>
  );
}

/* ---------- Pins, drawn the way Boardcast Studio's fallback template lays them out ---------- */

type Art = "rooftops" | "tram" | "temple" | "sea" | "market" | "bridge";
export type SamplePin = { title: string; bg: string; ink: string; art: string; scene: Art };

export const SAMPLE_PINS: SamplePin[] = [
  { title: "The 28 tram, stop by stop", bg: "#b8336a", ink: "#ffffff", art: "#f8dbe8", scene: "tram" },
  { title: "48 hours in Porto", bg: "#14532d", ink: "#dcfce7", art: "#bbe5c8", scene: "bridge" },
  { title: "Kyoto on ¥5,000 a day", bg: "#111827", ink: "#ffffff", art: "#e5e7eb", scene: "temple" },
  { title: "Porto’s best viewpoints, mapped", bg: "#6b1d3e", ink: "#fdf2f7", art: "#f3c6d8", scene: "rooftops" },
  { title: "What to eat at Nishiki Market", bg: "#1e3a5f", ink: "#e6effa", art: "#c9dbef", scene: "market" },
  { title: "Lisbon’s quiet beaches by train", bg: "#247b50", ink: "#ffffff", art: "#d6f0de", scene: "sea" },
];

export function Pin({ pin }: { pin: SamplePin }) {
  return (
    <div className="pin" style={{ ["--pin-bg" as string]: pin.bg, ["--pin-ink" as string]: pin.ink, ["--pin-art" as string]: pin.art }}>
      <div className="art"><Scene kind={pin.scene} ink={pin.bg} /></div>
      <div className="band">
        <span className="h">{pin.title}</span>
        <span className="u">yourblog.com</span>
      </div>
    </div>
  );
}

/** Flat drawings in the pin's own colours: the picture field of the fallback template. */
function Scene({ kind, ink }: { kind: Art; ink: string }) {
  const f = { fill: ink };
  const shapes: Record<Art, React.ReactNode> = {
    tram: <>
      <rect x="0" y="150" width="200" height="50" {...f} opacity=".25" />
      <rect x="38" y="78" width="124" height="74" rx="10" {...f} />
      <rect x="50" y="90" width="28" height="26" fill="#fff" opacity=".85" /><rect x="86" y="90" width="28" height="26" fill="#fff" opacity=".85" /><rect x="122" y="90" width="28" height="26" fill="#fff" opacity=".85" />
      <rect x="96" y="40" width="4" height="38" {...f} /><rect x="70" y="36" width="60" height="4" {...f} />
      <circle cx="66" cy="156" r="9" {...f} /><circle cx="134" cy="156" r="9" {...f} />
    </>,
    bridge: <>
      <rect x="0" y="160" width="200" height="40" {...f} opacity=".3" />
      <path d="M0 120 Q100 30 200 120" fill="none" stroke={ink} strokeWidth="9" />
      <rect x="0" y="116" width="200" height="8" {...f} />
      {[30, 60, 90, 120, 150, 170].map((x) => <rect key={x} x={x} y={x < 100 ? 120 - (x - 0) * 0.5 : 120 - (200 - x) * 0.5} width="3" height="40" {...f} opacity=".7" />)}
      <rect x="0" y="124" width="200" height="36" {...f} opacity=".12" />
    </>,
    temple: <>
      <rect x="0" y="170" width="200" height="30" {...f} opacity=".25" />
      <path d="M30 80 L170 80 L150 64 L50 64 Z" {...f} />
      <rect x="44" y="80" width="112" height="10" {...f} />
      <rect x="58" y="90" width="12" height="80" {...f} /><rect x="130" y="90" width="12" height="80" {...f} />
      <rect x="50" y="110" width="100" height="8" {...f} />
      <circle cx="160" cy="36" r="14" {...f} opacity=".35" />
    </>,
    rooftops: <>
      <path d="M0 200 L0 120 L30 96 L60 120 L60 104 L94 76 L128 104 L128 124 L160 96 L200 126 L200 200 Z" {...f} />
      {[18, 76, 108, 150, 178].map((x, i) => <rect key={x} x={x} y={i % 2 ? 140 : 152} width="10" height="14" fill="#fff" opacity=".7" />)}
      <circle cx="40" cy="40" r="16" {...f} opacity=".3" />
    </>,
    market: <>
      <rect x="0" y="60" width="200" height="16" {...f} />
      {[0, 40, 80, 120, 160].map((x, i) => <path key={x} d={`M${x} 76 h40 v18 q-10 10 -20 0 q-10 10 -20 0 z`} {...f} opacity={i % 2 ? 1 : 0.55} />)}
      {[24, 60, 100, 140, 176].map((x) => <circle key={x} cx={x} cy="150" r="13" {...f} opacity=".75" />)}
      <rect x="0" y="168" width="200" height="32" {...f} opacity=".3" />
    </>,
    sea: <>
      <circle cx="140" cy="70" r="26" {...f} opacity=".4" />
      <rect x="0" y="118" width="200" height="82" {...f} opacity=".55" />
      <path d="M0 140 q25 -10 50 0 t50 0 t50 0 t50 0" fill="none" stroke="#fff" strokeWidth="4" opacity=".6" />
      <path d="M0 168 q25 -10 50 0 t50 0 t50 0 t50 0" fill="none" stroke="#fff" strokeWidth="4" opacity=".4" />
    </>,
  };
  return <svg viewBox="0 0 200 200" preserveAspectRatio="xMidYMid slice" aria-hidden="true">{shapes[kind]}</svg>;
}

/** A Pinterest-style board of pins that drifts upward: the hero's moving picture. */
export function Wall() {
  const cols = [0, 1, 2, 3].map((c) => [0, 1, 2].map((i) => SAMPLE_PINS[(c * 2 + i) % SAMPLE_PINS.length]));
  return (
    <div className="wall" data-ui role="img" aria-label="A board of pins made by Boardcast Studio for travel articles: the 28 tram, 48 hours in Porto, Kyoto on ¥5,000 a day and others">
      {cols.map((col, c) => (
        <div className="col" key={c} aria-hidden="true">
          {[...col, ...col].map((p, i) => <Pin key={i} pin={p} />)}
        </div>
      ))}
    </div>
  );
}

/** History, as Boardcast Studio keeps it: each published pin with its Pinterest pin ID. */
export function HistoryShot() {
  const rows: [string, string, string, number][] = [
    ["48 hours in Porto", "Portugal travel", "1042 3317 8820", 1],
    ["Kyoto on ¥5,000 a day", "Japan travel", "1042 3317 9154", 2],
    ["Porto’s best viewpoints", "City breaks", "1042 3318 0071", 3],
  ];
  return (
    <ol className="history" data-ui aria-label="History, as Boardcast Studio keeps it: each published pin with its Pinterest pin ID">
      {rows.map(([t, b, id, i]) => (
        <li key={id}>
          <span className="thumb" aria-hidden="true"><Pin pin={SAMPLE_PINS[i]} /></span>
          <span><b>{t}</b><span className="id">{b} · pin {id}</span></span>
          <span className="ok">Published</span>
        </li>
      ))}
    </ol>
  );
}

/** Everything stored about the Pinterest account, row by row. */
export function StoredShot() {
  const rows: [string, string][] = [
    ["Account name", "@yourname"],
    ["Access token", "Kept on the server, never sent to the browser"],
    ["Refresh token and its expiry", "Kept on the server"],
    ["Boards", "5 names and IDs"],
    ["Pins it created", "23 Pinterest pin IDs, for History"],
  ];
  return (
    <dl className="stored" data-ui aria-label="What Boardcast Studio stores about the Pinterest account">
      {rows.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}
    </dl>
  );
}

/** The Pinterest panel in Settings, with the button that deletes everything stored from Pinterest. */
export function SettingsShot() {
  return (
    <div className="settings-shot" data-ui role="img" aria-label="Settings: connected as @yourname, with the button Disconnect and delete Pinterest data">
      <b>Pinterest</b>
      <span>Connected as <strong>@yourname</strong> · token renews automatically.</span>
      <span className="btnish">Disconnect and delete Pinterest data</span>
      <span className="note">Deletes the token, your boards, all scheduled pins and the publishing history from Boardcast Studio. Your drafted pins stay.</span>
    </div>
  );
}

/** Studio, cropped: one pin, its text fields, and the tick that schedules it. */
export function StudioShot() {
  return (
    <div className="studio" data-ui role="img" aria-label="Studio: a pin titled 'The 28 tram, stop by stop', ticked, and scheduled for Tuesday 08:00 on the board Portugal travel">
      <Pin pin={SAMPLE_PINS[0]} />
      <div className="fields" aria-hidden="true">
        <div className="field"><b>Pin title</b><span>The 28 tram, stop by stop: Lisbon’s oldest line from Martim Moniz to Prazeres</span></div>
        <div className="field"><b>Board</b><span>Portugal travel</span></div>
        <div className="field"><b>Links to</b><span>yourblog.com/lisbon-28-tram</span></div>
        <div className="tick">
          <span className="box"><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="4"><path d="M4 12l5 5L20 6" /></svg></span>
          <span>Ticked · Tue 08:00</span>
        </div>
      </div>
    </div>
  );
}
