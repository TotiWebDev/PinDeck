import Link from "next/link";
import type { Metadata } from "next";
import { Mark } from "@/components/Mark.tsx";

export const metadata: Metadata = { title: "Privacy policy · Boardcast" };

// Public page (see proxy.ts): Pinterest's app review needs a reachable privacy policy URL.
export default function Privacy() {
  const blog = process.env.WP_URL?.replace(/\/$/, "");
  return (
    <main className="main" style={{ maxWidth: 760, margin: "0 auto" }}>
      <span className="brand"><Mark />Boardcast</span>
      <h1>Privacy policy</h1>
      <p className="muted">Last updated 3 December 2026</p>

      <h2>Who this covers</h2>
      <p>Boardcast is a private, single-user tool. It is run by the owner of {blog ? <a href={blog}>{blog.replace(/^https?:\/\//, "")}</a> : "the connected blog"} to publish pins for their own articles on their own Pinterest account. Nobody else can sign up or log in, and it collects no data from visitors or other Pinterest users.</p>

      <h2>What data it stores</h2>
      <ul>
        <li><strong>Pinterest:</strong> an access token for the owner’s account, the owner’s username, the names and IDs of their boards, and the IDs of pins the app created.</li>
        <li><strong>WordPress:</strong> the public title, text, categories, link and featured image of the owner’s published posts.</li>
        <li><strong>App content:</strong> the pin text, images, templates and publishing schedule the owner creates.</li>
        <li><strong>Cookies:</strong> one login cookie that keeps the owner signed in. No tracking or advertising cookies, and no analytics.</li>
      </ul>

      <h2>How it is used</h2>
      <p>Only to design, schedule and publish pins that link to the owner’s own articles, and to show what has been published. Boardcast does not read other people’s pins or boards, follow, comment, message, or create ads. Data is never sold, rented or used for advertising.</p>

      <h2>Services that process data</h2>
      <ul>
        <li><strong>Pinterest</strong>: receives the pins the owner publishes.</li>
        <li><strong>Google Gemini</strong>: receives post titles and text to draft pin titles, descriptions and image text.</li>
        <li><strong>Supabase</strong> (database and file storage) and <strong>Vercel</strong> (hosting): store and run the app.</li>
      </ul>

      <h2>Security</h2>
      <p>The app is protected by a username and password. Pinterest tokens are kept on the server only and are never shown in the browser. All connections use HTTPS.</p>

      <h2>Keeping and deleting data</h2>
      <p>Data is kept while the owner uses the app. In Settings, “Disconnect and delete Pinterest data” immediately deletes the access token, username, boards, schedule and publishing history. Access can also be revoked at any time in Pinterest under Settings → Security and logins → Apps, which stops the app from reaching the account. On request, all other stored data is deleted within 30 days.</p>

      <h2>Contact</h2>
      <p>For questions or deletion requests, use the contact page of {blog ? <a href={blog}>{blog.replace(/^https?:\/\//, "")}</a> : "the blog"}.</p>

      <p><Link href="/about">About Boardcast</Link> · <Link href="/login">Log in</Link></p>
    </main>
  );
}
