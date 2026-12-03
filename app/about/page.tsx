import Link from "next/link";
import { Mark } from "@/components/Mark.tsx";

// Public page describing the app — Pinterest's app review asks for a site that explains the integration.
export default function About() {
  return (
    <main className="main" style={{ maxWidth: 760, margin: "0 auto" }}>
      <span className="brand"><Mark />Boardcast</span>
      <h1>Pins for my own blog, on a schedule</h1>
      <p>Boardcast is a private tool used by one blogger to share their own WordPress articles on their own Pinterest account.</p>
      <h2>What it does with Pinterest</h2>
      <ul>
        <li>Reads the list of the account owner’s boards, so each pin can go to a fitting board.</li>
        <li>Creates pins linking to the owner’s own blog articles. The owner reviews and picks every pin before it is scheduled; nothing is published automatically.</li>
        <li>Stores the IDs of pins it created, to show a publishing history.</li>
      </ul>
      <p>It does not read other users’ data, follow, comment, or create ads. Pin text is drafted with Google Gemini; the owner edits and approves it.</p>
      <p><Link href="/privacy">Privacy policy</Link> · <Link href="/login">Log in</Link></p>
    </main>
  );
}
