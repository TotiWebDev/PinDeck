import type { Metadata } from "next";
import Link from "next/link";
import "../site.css";
import { plan } from "@/lib/distribute.ts";
import { Footer, HistoryShot, StudioShot, TopBar, Wall, Arrow } from "@/components/site.tsx";
import { Reveal } from "@/components/Reveal.tsx";
import { Queue, type QPin, type QPlaced, type QSetup } from "./Queue.tsx";
import { Faq } from "./Faq.tsx";

export const metadata: Metadata = { title: "About · Boardcast Studio", description: "Boardcast Studio turns one blogger’s posts and article links into Pinterest pins. The owner ticks every pin before it is scheduled." };
// The sample queue is scheduled from "now", so the page is rebuilt hourly rather than frozen at build time.
export const revalidate = 3600;

// Sample data for the live queue (shown on the page as an example, not real account data).
const SETUP: Omit<QSetup, "nowIso"> = {
  tz: "Europe/London", slots: ["08:00", "12:30", "19:00"], dailyCap: 3, minGapDays: 1,
  boards: { pt: "Portugal travel", cb: "City breaks", eu: "Europe on a budget", jp: "Japan travel", fd: "Food on the road" },
  postBoards: { porto: ["pt", "cb", "eu"], kyoto: ["jp", "fd", "cb"], lisbon: ["pt", "eu", "cb"] },
  posts: {
    porto: { title: "48 hours in Porto", url: "yourblog.com/48-hours-in-porto" },
    kyoto: { title: "Kyoto on ¥5,000 a day", url: "yourblog.com/kyoto-on-a-budget" },
    lisbon: { title: "Lisbon’s 28 tram, stop by stop", url: "yourblog.com/lisbon-28-tram" },
  },
};
const TICKED: QPin[] = [
  { id: "p1", postId: "porto", title: "48 hours in Porto" },
  { id: "p2", postId: "porto", title: "Porto’s best viewpoints, mapped" },
  { id: "p3", postId: "porto", title: "Where to eat francesinha" },
  { id: "k1", postId: "kyoto", title: "Kyoto on ¥5,000 a day" },
  { id: "k2", postId: "kyoto", title: "Kyoto’s temples before 8am" },
  { id: "k3", postId: "kyoto", title: "What to eat at Nishiki Market" },
];
const DRAFTS: QPin[] = [
  { id: "l1", postId: "lisbon", title: "The 28 tram, stop by stop" },
  { id: "l2", postId: "lisbon", title: "Ride the 28 without the queue" },
  { id: "l3", postId: "lisbon", title: "Six stops worth getting off" },
];

/** Places the already-ticked sample pins from two days ago, with the same scheduler the app uses. */
function sampleQueue(now: Date): QPlaced[] {
  const out: QPlaced[] = [];
  for (const postId of ["porto", "kyoto"]) {
    const pins = TICKED.filter((p) => p.postId === postId);
    const spots = plan({
      pins, boards: SETUP.postBoards[postId].map((id) => ({ id, dailyCap: 1 })),
      existing: out.map((p) => ({ boardId: p.boardId, postId: p.postId, at: new Date(p.at) })),
      tz: SETUP.tz, slots: SETUP.slots, dailyCap: SETUP.dailyCap, minGapDays: SETUP.minGapDays,
      from: new Date(now.getTime() - 2 * 86_400_000),
    });
    for (const s of spots) out.push({ ...pins.find((p) => p.id === s.pinId)!, boardId: s.boardId, at: s.at.toISOString() });
  }
  return out;
}

const FAQ = [
  { q: "Who can use Boardcast Studio?", a: "Only its owner. It runs one blog and one Pinterest account, behind a username and password. Nobody can sign up." },
  { q: "Does it ever publish without me?", a: "No. New posts get draft pins at most. A pin is scheduled only after the owner ticks it, and can be moved or unticked until its time." },
  { q: "What does Google Gemini see?", a: "The title and text of the article the pins are for, to draft pin titles, descriptions and image text. Nothing from Pinterest." },
  { q: "Can I disconnect Pinterest?", a: "Yes. Settings has “Disconnect and delete Pinterest data”, which deletes the token, boards, schedule and history at once. Access can also be removed in Pinterest’s own settings." },
  { q: "Where is the data kept?", a: "In the owner’s Supabase database and storage, run on Vercel, over HTTPS. Pinterest tokens stay on the server and never reach the browser." },
  { q: "What if Pinterest rejects a pin?", a: "Boardcast Studio tries again 15 and 30 minutes later. After that the pin shows on Today and in History with Pinterest’s message and a Retry button." },
];

export default function About() {
  const now = new Date();
  return (
    <div className="site">
      <Reveal />
      <TopBar />

      <section className="hero" aria-labelledby="name">
        <div className="tile name"><h1 id="name">Boardcast Studio</h1></div>
        <div className="tile shot wallcell shutter"><Wall /></div>
        <div className="tile shot studiocell"><StudioShot /></div>
        <div className="pair">
          <div className="tile ink">
            <p className="large">Turns one blogger’s posts and article links into Pinterest pins.</p>
          </div>
          <Link href="#queue" className="tile accent tile-link" aria-label="Every pin waits for a tick. Try the queue">
            <span className="large">Every pin waits for a tick.</span>
            <Arrow size={44} />
          </Link>
        </div>
      </section>

      <section id="how" className="tile stages" aria-labelledby="how-h" data-reveal style={{ padding: "48px 24px 40px" }}>
        <h2 id="how-h">From post to pin</h2>
        <div className="bar" data-ui role="img" aria-label="Four stages, each as wide as the time it takes">
          <div><span className="d">Within five minutes</span><span className="c">First, a new post on the blog is found.</span></div>
          <div><span className="d">About a minute</span><span className="c">Then Gemini drafts pins on the owner’s templates.</span></div>
          <div><span className="d">When the owner is ready</span><span className="c">Then the owner edits the pins and ticks each one to keep.</span></div>
          <div><span className="d">Over the following days</span><span className="c">Last, each ticked pin goes out at one of the owner’s times, on a board it isn’t on yet, and lands in History.</span></div>
        </div>
      </section>

      <section id="queue" className="tile ink queue" aria-labelledby="queue-h">
        <header data-reveal>
          <h2 id="queue-h">The queue</h2>
          <p>A sample week. Tick one of the drafts at the bottom: Boardcast Studio’s scheduler gives it a board and a free slot, never two pins of one article on the same board or the same day.</p>
        </header>
        <Queue setup={{ ...SETUP, nowIso: now.toISOString() }} placed={sampleQueue(now)} drafts={DRAFTS} />
      </section>

      <section id="access" className="access" aria-labelledby="access-h">
        <div className="tile words" data-reveal>
          <h2 id="access-h">Access</h2>
          <div className="bars">
            <details open>
              <summary>Read your boards</summary>
              <dl>
                <dt>To list the owner’s boards, so each pin can go to one that fits.</dt><dd>boards:read</dd>
                <dt>Secret boards too, so the owner can pin to them.</dt><dd>boards:read_secret</dd>
                <dt>Used when Pinterest is connected and when Boards are synced.</dt><dd>On request</dd>
              </dl>
            </details>
            <details>
              <summary>Create boards</summary>
              <dl>
                <dt>Only when the owner adds a new board on the Boards page.</dt><dd>boards:write</dd>
              </dl>
            </details>
            <details>
              <summary>Create pins</summary>
              <dl>
                <dt>Only pins the owner ticked, each at the time it was given.</dt><dd>pins:write</dd>
                <dt>Pinterest requires it alongside pins:write to create a pin; the app reads no pins.</dt><dd>pins:read</dd>
                <dt>The same, for pins on the owner’s secret boards.</dt><dd>pins:write_secret, pins:read_secret</dd>
                <dt>Each pin links to the owner’s own article.</dt><dd>One per slot</dd>
              </dl>
            </details>
            <details>
              <summary>Read the account name</summary>
              <dl>
                <dt>To show which Pinterest account is connected.</dt><dd>user_accounts:read</dd>
              </dl>
            </details>
          </div>
        </div>
        <div className="aside">
          <div className="tile accent never" data-reveal>
            <h3>It never</h3>
            <ul>
              <li>Publishes a pin the owner didn’t tick</li>
              <li>Reads other people’s pins or boards</li>
              <li>Follows, saves, comments or messages</li>
              <li>Creates ads or reads analytics of pins it didn’t publish</li>
              <li>Shares or sells any data</li>
            </ul>
          </div>
          <div className="tile ground" data-reveal>
            <h3>It stores</h3>
            <ul>
              <li>The access token, kept on the server</li>
              <li>The account name, board names and IDs</li>
              <li>IDs of the pins it created, for History</li>
              <li><Link className="text-link" href="/privacy">Read the privacy policy</Link></li>
            </ul>
            <HistoryShot />
          </div>
        </div>
      </section>

      <Faq items={FAQ} />
      <Footer />
    </div>
  );
}
