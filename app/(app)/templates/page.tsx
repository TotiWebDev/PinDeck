import Link from "next/link";
import { db, must, type Template } from "@/lib/db.ts";
import { Submit } from "@/components/Submit.tsx";
import { Flash } from "@/components/Flash.tsx";
import { Icon } from "@/components/Icon.tsx";
import { addBuiltInStyles } from "@/app/actions.ts";
import { BUILT_IN } from "@/lib/styles.ts";

export default async function Templates({ searchParams }: { searchParams: Promise<{ error?: string; ok?: string }> }) {
  const sp = await searchParams;
  const templates = must(await db.from("templates").select("*").order("created_at")) as Template[];
  const stamp = Date.now(); // previews change when a template is saved, so never reuse a cached one
  const sample = (await db.from("pins").select("id").order("created_at", { ascending: false }).limit(1)).data?.[0]?.id;
  return (
    <>
      <div className="head">
        <div>
          <h1>Templates</h1>
          <p className="sub">New pins rotate through the templates set to “Use for new pins”. Open one to change it in the editor.</p>
        </div>
        <Link className="btn primary" href="/templates/new"><Icon name="plus" />New template</Link>
      </div>
      <Flash sp={sp} />
      <section className="tplgrid" aria-label="Your templates">
        {templates.map((t) => (
          <Link key={t.id} href={`/templates/${t.id}`} className="card tplcard">
            {sample
              ? <img src={`/api/pins/${sample}/image?t=${t.id}&r=${stamp}`} alt={`Preview of ${t.name}`} loading="lazy" />
              : <span className="small muted noprev">Make pins for a post to see a preview</span>}
            <span className="row between" style={{ gap: 8 }}><strong className="ellipsis">{t.name}</strong><span className={`tag ${t.active ? "published" : "draft"}`}>{t.active ? "In use" : "Off"}</span></span>
          </Link>
        ))}
      </section>
      <section className="card pad row" aria-labelledby="styles-h" style={{ justifyContent: "space-between" }}>
        <div className="stack" style={{ gap: 4 }}>
          <h2 id="styles-h">Built-in styles</h2>
          <span className="muted">{BUILT_IN.map((t) => t.name).join(" · ")}. The collages fill their extra squares with more photos from the article.</span>
        </div>
        <form action={addBuiltInStyles}><Submit className="btn">Add the built-in styles</Submit></form>
      </section>
      <section className="card pad stack" style={{ gap: 6 }} aria-labelledby="canva-h">
        <h2 id="canva-h" style={{ fontSize: 16 }}>Bringing a Canva design in</h2>
        <span>Download your 1000 × 1500 pin design from Canva as PNG without the photo and the text you want filled in. Start a new template, upload it as the background, then drag the photo and text boxes into place.</span>
      </section>
    </>
  );
}
