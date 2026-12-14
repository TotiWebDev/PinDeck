import { db, must, type Template } from "@/lib/db.ts";
import { Submit } from "@/components/Submit.tsx";
import { Flash } from "@/components/Flash.tsx";
import { addBuiltInStyles, saveTemplate } from "@/app/actions.ts";
import { BUILT_IN } from "@/lib/styles.ts";

const EXAMPLE = JSON.stringify([
  { kind: "image", x: 0, y: 0, w: 1000, h: 900 },
  { kind: "headline", x: 80, y: 960, w: 840, h: 320, size: 96, min: 48, color: "#ffffff", weight: 700, align: "left" },
  { kind: "subline", x: 80, y: 1290, w: 840, h: 80, size: 40, min: 28, color: "#ffffff" },
  { kind: "url", x: 80, y: 1400, w: 840, h: 50, size: 30, color: "#ffffff", weight: 700 },
], null, 1);

function TemplateForm({ t, sampleId }: { t?: Template; sampleId?: string }) {
  return (
    <form action={saveTemplate} className="card pad" style={{ display: "grid", gridTemplateColumns: "minmax(140px,200px) minmax(0,1fr)", gap: 24 }}>
      {t ? <input type="hidden" name="template_id" value={t.id} /> : null}
      <div>
        {t && sampleId
          ? <img src={`/api/pins/${sampleId}/image?t=${t.id}&r=${Date.now()}`} alt={`Preview of ${t.name}`} style={{ width: "100%", aspectRatio: "2/3", borderRadius: 8, background: "var(--raised)" }} />
          : <div className="small muted" style={{ aspectRatio: "2/3", borderRadius: 8, background: "var(--raised)", display: "grid", placeItems: "center", padding: 12, textAlign: "center" }}>{t ? "Make pins for a post to see a preview" : "New template"}</div>}
      </div>
      <div className="stack" style={{ gap: 12 }}>
        <div className="row" style={{ alignItems: "flex-end" }}>
          <label className="field grow">Name<input name="name" required defaultValue={t?.name ?? ""} /></label>
          <label className="row small"><input type="checkbox" name="active" defaultChecked={t?.active ?? true} />Use for new pins</label>
        </div>
        <div className="row">
          <label className="field grow">Background from Canva (PNG or JPG, 1000 × 1500){t?.background_url ? " — uploaded" : ""}<input type="file" name="background" accept=".png,.jpg,.jpeg" /></label>
          <label className="field grow">Brand font (TTF, OTF or WOFF){t?.font_url ? " — uploaded" : ""}<input type="file" name="font" accept=".ttf,.otf,.woff" /></label>
        </div>
        <label className="field">Boxes (position in px on the 1000 × 1500 pin; kinds: image, headline, subline, tagline, text, url, panel; "text" shows its own "text" words, "stroke" and "strokeColor" outline the letters; see lib/db.ts for every option)
          <textarea name="boxes" rows={8} defaultValue={t ? JSON.stringify(t.boxes, null, 1) : EXAMPLE} style={{ fontFamily: "ui-monospace, monospace", fontSize: 12 }} />
        </label>
        <div><Submit className="btn primary">{t ? "Save" : "Add template"}</Submit></div>
      </div>
    </form>
  );
}

export default async function Templates({ searchParams }: { searchParams: Promise<{ error?: string; ok?: string }> }) {
  const sp = await searchParams;
  const templates = must(await db.from("templates").select("*").order("created_at")) as Template[];
  const sample = (await db.from("pins").select("id").order("created_at", { ascending: false }).limit(1)).data?.[0]?.id;
  return (
    <>
      <div className="stack" style={{ gap: 4 }}>
        <h1>Templates</h1>
        <span className="muted">New pins rotate through the active templates. Until you add one, pins use the built-in layout.</span>
      </div>
      <Flash sp={sp} />
      <section className="card pad row" aria-labelledby="styles-h" style={{ justifyContent: "space-between" }}>
        <div className="stack" style={{ gap: 4 }}>
          <h2 id="styles-h">Built-in styles</h2>
          <span className="muted">{BUILT_IN.map((t) => t.name).join(" · ")}. The collages fill their extra squares with more photos from the article.</span>
        </div>
        <form action={addBuiltInStyles}><Submit className="btn primary">Add the built-in styles</Submit></form>
      </section>
      <section className="card pad stack" style={{ gap: 8 }} aria-label="How to bring a Canva template in">
        <h2 style={{ fontSize: 16 }}>From Canva in three steps</h2>
        <span>1. In Canva, open your pin design (1000 × 1500), delete the photo and the text you want filled in, and download it as PNG.</span>
        <span>2. For each removed element, note its position and size from Canva’s Position panel (scale them if your design isn’t 1000 × 1500).</span>
        <span>3. Upload the PNG below and enter those boxes. The post photo is drawn in “image” boxes, Gemini’s text in “headline”, “subline” and “tagline”, fixed words in “text”, your domain in “url”.</span>
      </section>
      {templates.map((t) => <TemplateForm key={t.id} t={t} sampleId={sample} />)}
      <TemplateForm />
    </>
  );
}
