"use client";
import { useEffect, useState } from "react";

/** Re-renders the pin as the form changes (text, photo, template), before anything is saved. */
export function LivePreview({ formId, pinId, saved, alt }: { formId: string; pinId: string; saved: string; alt: string }) {
  const [src, setSrc] = useState(saved);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    const form = document.getElementById(formId) as HTMLFormElement | null;
    if (!form) return;
    let timer: ReturnType<typeof setTimeout>;
    const update = () => {
      clearTimeout(timer);
      timer = setTimeout(() => {
        const f = new FormData(form);
        const q = new URLSearchParams({ preview: "1", h: String(f.get("headline") ?? ""), s: String(f.get("subline") ?? ""), img: String(f.get("image_url") ?? ""), t: String(f.get("template_id") || "none") });
        setBusy(true);
        setSrc(`/api/pins/${pinId}/image?${q}`);
      }, 450);
    };
    form.addEventListener("input", update);
    form.addEventListener("change", update);
    return () => { clearTimeout(timer); form.removeEventListener("input", update); form.removeEventListener("change", update); };
  }, [formId, pinId]);
  return (
    <div style={{ position: "relative" }}>
      <img className="pinimg" src={src} alt={alt} onLoad={() => setBusy(false)} onError={() => setBusy(false)} style={{ opacity: busy ? 0.6 : 1, transition: "opacity .2s" }} />
      <span className="chip" style={{ position: "absolute", top: 12, left: 12, background: "rgba(255,255,255,.94)" }} aria-live="polite">{busy ? "Updating…" : "Live preview"}</span>
    </div>
  );
}

/** Shows the chosen file's name on the upload tile and lets the upload win over the picked photo. */
export function UploadTile() {
  const [name, setName] = useState("");
  return (
    <label className="up">
      <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" aria-hidden="true"><path d="M12 16V4M7 9l5-5 5 5M5 20h14" /></svg>
      <span className="ellipsis" style={{ maxWidth: "90%" }}>{name || "Upload"}</span>
      <input type="file" name="photo" accept=".png,.jpg,.jpeg" aria-label="Upload your own photo (PNG or JPG)" onChange={(e) => setName(e.target.files?.[0]?.name ?? "")} />
    </label>
  );
}
