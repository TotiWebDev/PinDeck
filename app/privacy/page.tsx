import Link from "next/link";

export default function Privacy() {
  return (
    <main className="main" style={{ maxWidth: 760, margin: "0 auto" }}>
      <h1>Privacy policy</h1>
      <p className="muted">Last updated 1 December 2026</p>
      <p>Boardcast is a single-user tool operated by the owner of the connected blog and Pinterest account. It has no other users.</p>
      <h2>Data we store</h2>
      <ul>
        <li>Pinterest: an access token for the owner’s account, the owner’s board names and IDs, and the IDs of pins created by the app.</li>
        <li>WordPress: the public title, text, categories and featured image of the owner’s published posts.</li>
        <li>The pin text and schedules the owner creates.</li>
      </ul>
      <h2>How it is used</h2>
      <p>Only to create and schedule pins for the owner’s articles. Post text is sent to Google Gemini to draft pin titles and descriptions. Nothing is sold or shared with anyone else.</p>
      <h2>Deleting data</h2>
      <p>Disconnecting the app in Pinterest settings revokes its access. The owner can delete all stored data at any time; contact the blog’s owner via the contact page of the blog.</p>
      <p><Link href="/about">About Boardcast</Link></p>
    </main>
  );
}
