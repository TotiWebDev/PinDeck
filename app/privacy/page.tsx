import type { Metadata } from "next";
import "../site.css";
import { Footer, HistoryShot, SettingsShot, StoredShot, TopBar, Wall } from "@/components/site.tsx";
import { Reveal } from "@/components/Reveal.tsx";

export const metadata: Metadata = { title: "Privacy policy · Boardcast Studio" };

// Public page (see proxy.ts): Pinterest's app review needs a reachable privacy policy URL.
export default function Privacy() {
  const blog = process.env.WP_URL?.replace(/\/$/, "");
  const blogLink = blog ? <a className="text-link" href={blog}>{blog.replace(/^https?:\/\//, "")}</a> : null;
  return (
    <div className="site">
      <Reveal />
      <TopBar />

      <section className="doc-head" aria-labelledby="title">
        <div className="tile name">
          <div style={{ display: "flex", flexDirection: "column", gap: 24 }}>
            <h1 id="title">Boardcast Studio privacy policy</h1>
            <p className="large measure">Boardcast Studio is a private tool for one blog and one Pinterest account. It collects nothing from visitors or other Pinterest users.</p>
          </div>
          <nav aria-label="On this page">
            <ul className="contents">
              {[["who", "Who this covers"], ["use", "How it is used"], ["stores", "What it stores"], ["services", "Services"], ["security", "Security"], ["delete", "Deleting data"], ["contact-h", "Contact"]].map(([id, t]) => (
                <li key={id}><a className="text-link" href={`#${id}`}>{t}</a></li>
              ))}
            </ul>
          </nav>
        </div>
        <div className="tile shot sum" style={{ padding: 0, minHeight: 320 }}><Wall /></div>
      </section>

      <div className="doc">
        <div className="col">
          <section className="tile" aria-labelledby="who" data-reveal>
            <h2 id="who">Who this covers</h2>
            <p className="measure">Boardcast Studio is a private, single-user tool. It is run by the owner of {blogLink ?? "the connected blog"} to publish pins for their own articles on their own Pinterest account. Nobody else can sign up or log in.</p>
            <p className="small" style={{ color: "var(--soft)" }}>Last updated 4 December 2026</p>
          </section>
          <section className="tile" aria-labelledby="security" data-reveal>
            <h2 id="security">Security</h2>
            <p className="measure">The app is protected by a username and password. Pinterest tokens are kept on the server only and are never shown in the browser. All connections use HTTPS.</p>
          </section>
        </div>

        <section className="tile ink seven" aria-labelledby="use" data-reveal>
          <h2 id="use">How it is used</h2>
          <p className="measure">Only to design, schedule and publish pins that link to the owner’s own articles, and to show what has been published. A pin is published only after the owner ticks it. Boardcast Studio does not read other people’s pins or boards, follow, comment, message, or create ads. Data is never sold, rented or used for advertising.</p>
          <HistoryShot />
        </section>

        <section className="tile wide ground pair" aria-labelledby="stores" data-reveal>
          <div>
          <h2 id="stores">What data it stores</h2>
          <ul className="measure">
            <li><strong>Pinterest:</strong> an access token for the owner’s account, the owner’s username, the names and IDs of their boards, the IDs of pins the app created, and those pins’ daily impressions, clicks and saves (shown only to the owner, to see which boards, styles and posting times work best).</li>
            <li><strong>WordPress:</strong> the public title, text, categories, link and featured image of the owner’s published posts.</li>
            <li><strong>Articles added by link:</strong> the public title, description, text and photo addresses of each web page the owner pastes in to make pins from.</li>
            <li><strong>App content:</strong> the pin text, images, templates and publishing schedule the owner creates.</li>
            <li><strong>Cookies:</strong> one login cookie that keeps the owner signed in. No tracking or advertising cookies, and no analytics.</li>
          </ul>
          </div>
          <StoredShot />
        </section>

        <section className="tile" aria-labelledby="services" data-reveal>
          <h2 id="services">Services that process data</h2>
          <ul>
            <li><strong>Pinterest</strong> receives the pins the owner publishes.</li>
            <li><strong>Google Gemini</strong> receives article titles and text to draft pin titles, descriptions and image text.</li>
            <li><strong>Supabase</strong> (database and file storage) and <strong>Vercel</strong> (hosting) store and run the app.</li>
          </ul>
        </section>


        <section className="tile accent wide pair" aria-labelledby="delete" data-reveal>
          <div>
          <h2 id="delete">Keeping and deleting data</h2>
          <p className="measure">Data is kept while the owner uses the app. In Settings, “Disconnect and delete Pinterest data” immediately deletes the access token, username, boards, schedule and publishing history. Access can also be revoked at any time in Pinterest under Settings → Security and logins → Apps, which stops the app from reaching the account. On request, all other stored data is deleted within 30 days.</p>
          </div>
          <SettingsShot />
        </section>

        <section id="contact" className="tile soft" aria-labelledby="contact-h" data-reveal>
          <h2 id="contact-h">Contact</h2>
          <p className="large measure">For questions or deletion requests, use the contact page of {blogLink ?? "the blog"}.</p>
        </section>
      </div>

      <Footer />
    </div>
  );
}
