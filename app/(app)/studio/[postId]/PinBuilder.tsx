"use client";
import "@/components/pinFonts.ts";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import type { Box } from "@/lib/db.ts";
import { pinImagePath } from "@/lib/pinimage.ts";
import { FALLBACK, FONTS, H, PinLayout, W, fontKey, fontOf, measureBox } from "@/components/PinLayout.tsx";
import { Icon } from "@/components/Icon.tsx";
import { Submit } from "@/components/Submit.tsx";
import { fitText } from "@/lib/fit.ts";
import { snapMove, snapResize } from "@/lib/snap.ts";
import { over, parse, ratio, type RGBA } from "@/lib/contrast.ts";
import { addBrandColor, addVariation, altFromPhoto, saveAsTemplate, saveTemplate as saveTemplateForm, applyStyleToAll, deletePin, duplicate, otherPhotos, regenerate, regenerateAll, savePin } from "@/app/actions.ts";

type Style = { id: string; name: string; boxes: Box[]; background_url: string | null; font_url?: string | null };
type Other = { id: string; title: string; photos: string[] };
type Tpl = { id: string; name: string; active: boolean; background_url: string | null; font_url: string | null };
type Props = {
  tpl?: Tpl; // set: editing a template (Templates page) instead of a pin
  editable: boolean; host: string; styles: Style[]; styleId: string; boxes: Box[];
  photos: string[]; others: Other[] | null; used: string[]; brand: string[]; headline: string; subline: string; tagline: string; // others: null until the Other articles tab first opens
  post: { id: string; title: string; url: string };
  pin: { id: string; title: string; description: string; alt_text: string };
  pins: { id: string; src: string; status: string; href: string }[];
  scheduleHref: string; drafts: number;
};

const SWATCHES = ["#ffffff", "#111827", "#1f4d4a", "#3d8f95", "#c07f86", "#b8336a", "#f4f1ec", "#e8c26a"];
const NAMES: Record<Box["kind"], string> = { image: "Photo", headline: "Headline", subline: "Subline", tagline: "Tagline", text: "Text", url: "Website", panel: "Shape" };
const FONT_NAMES: Record<keyof typeof FONTS, string> = { marker: "Marker", bubble: "Bubbly", script: "Round script",
  montserrat: "Montserrat", poppins: "Poppins", caveat: "Caveat handwriting", quicksand: "Quicksand", archivo: "Archivo black", brand: "Brand font" };
const GROUPS = ["Favourites", "Sans", "Script", "Display", "Brand"] as const;
const HANDLES = ["nw", "n", "ne", "e", "se", "s", "sw", "w"] as const;
const OFFSET = /^\s*-?[\d.]+px\s+-?[\d.]+px\s+0(px)?\s+/;
const SNAP = 10;

const hex = (c = "#ffffff") => {
  if (c.startsWith("#")) return c.length === 4 ? "#" + [...c.slice(1)].map((x) => x + x).join("") : c.slice(0, 7);
  const m = c.match(/[\d.]+/g);
  return m ? "#" + m.slice(0, 3).map((v) => Math.round(+v).toString(16).padStart(2, "0")).join("") : "#ffffff";
};
const alpha = (c?: string) => Number(c?.match(/rgba\([^)]*,\s*([\d.]+)\s*\)/)?.[1] ?? 1);
const withAlpha = (h: string, a: number) => a >= 1 ? h : `rgba(${parseInt(h.slice(1, 3), 16)},${parseInt(h.slice(3, 5), 16)},${parseInt(h.slice(5, 7), 16)},${Math.round(a * 100) / 100})`;
const label = (boxes: Box[], i: number) => {
  const k = boxes[i].kind, same = boxes.filter((b) => b.kind === k);
  return same.length > 1 ? `${NAMES[k]} ${same.indexOf(boxes[i]) + 1}` : NAMES[k];
};
const isText = (b?: Box) => !!b && b.kind !== "image" && b.kind !== "panel";
const count = (n: number, max: number, aim?: number) => <span className={`count${n > (aim ?? max) ? " over" : ""}`}>{n} / {aim ?? max}</span>;

/** Average colour of a photo, for the readability check; null when the photo's server does not allow reading its pixels. */
function useAverages(srcs: string[]) {
  const [avg, setAvg] = useState<Record<string, RGBA | null>>({});
  const key = srcs.join("|");
  useEffect(() => {
    for (const src of srcs) {
      if (src in avg) continue;
      const img = new Image();
      img.crossOrigin = "anonymous";
      img.onload = () => {
        let v: RGBA | null = null;
        try {
          const c = document.createElement("canvas"); c.width = c.height = 1;
          const g = c.getContext("2d")!; g.drawImage(img, 0, 0, 1, 1);
          const [r, gg, b] = g.getImageData(0, 0, 1, 1).data; v = [r, gg, b, 1];
        } catch { /* tainted canvas: no CORS */ }
        setAvg((a) => ({ ...a, [src]: v }));
      };
      img.onerror = () => setAvg((a) => ({ ...a, [src]: null }));
      img.src = src;
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  return avg;
}

/**
 * Studio editor: pins of the article on the left, the pin in the middle, Design / Photos / Pinterest text on the right.
 * A pin follows its template; small edits (words, photos, colours, nudges) keep that layout, "Unlock layout" allows adding and removing elements.
 * Everything is one form, saved only with Save.
 */
type Each = Pick<Props, "editable" | "styleId" | "boxes" | "photos" | "headline" | "subline" | "tagline" | "pin"> & { stamp: string };

/** Holds every pin of the article, so switching pins happens here without asking the server for the page again. */
export function PinBuilder({ each, start, used, ...shared }: Omit<Props, keyof Each | "used" | "others"> & { each: Each[]; start: string; used: [string, string][] }) {
  const [id, setId] = useState(start);
  const [brand, setBrand] = useState(shared.brand); // these outlive the editor, so what one pin saves is there on the next
  const [styles, setStyles] = useState(shared.styles);
  // Other articles' photos: fetched once, the first time any pin opens that tab, and kept while switching pins
  const [others, setOthers] = useState<Other[] | null>(null);
  const [othersError, setOthersError] = useState(false);
  const loadOthers = () => { setOthersError(false); otherPhotos(shared.post.id).then(setOthers, () => setOthersError(true)); };
  // What Save stored, per pin: Save no longer reloads the page, so switching pins must not bring back the older server copy.
  // Dropped once the server's copy is newer (Rewrite, Apply to all… come back with a new stamp).
  const [saved, setSaved] = useState<Record<string, { base: string; v: Partial<Each>; at: string }>>({});
  const fresh = (x: Each) => (saved[x.pin.id]?.base === x.stamp ? saved[x.pin.id] : undefined);
  const server = each.find((x) => x.pin.id === id) ?? each[0];
  const cur = { ...server, ...fresh(server)?.v };
  const pins = shared.pins.map((x) => { const e = each.find((y) => y.pin.id === x.id); const f = e && fresh(e); return f ? { ...x, src: pinImagePath({ id: x.id, updated_at: f.at }) } : x; });
  const onSaved = (v: Partial<Each>, at: string) => setSaved((m) => ({ ...m, [server.pin.id]: { base: server.stamp, v: { ...m[server.pin.id]?.v, ...v }, at } }));
  const switchTo = (next: string) => {
    setId(next);
    window.history.replaceState(null, "", shared.pins.find((x) => x.id === next)?.href); // keeps ?pin= right for reloads, no server request
  };
  // A photo counts as used when it is on any pin but this one
  const mine = used.filter(([, pin]) => pin !== cur.pin.id).map(([u]) => u);
  return <Editor key={server.pin.id + server.stamp} {...shared} {...cur} pins={pins} used={mine} onSwitch={switchTo} onSaved={onSaved} others={others} onOthers={others || othersError ? undefined : loadOthers} othersError={othersError} onRetryOthers={loadOthers} brand={brand} onBrand={setBrand} styles={styles} onStyles={setStyles} />;
}

/** Templates page: the same editor on a template, previewed with a sample article's photos and words. */
export function TemplateEditor({ tpl, boxes, photos, host, url, brand: start }: { tpl: Tpl; boxes: Box[]; photos: string[]; host: string; url: string; brand: string[] }) {
  const [brand, setBrand] = useState(start);
  return (
    <Editor tpl={tpl} editable host={host} styles={[]} styleId="" boxes={boxes} photos={photos} others={[]} used={[]} brand={brand} onBrand={setBrand}
      headline="48 hours in Porto: the perfect weekend" subline="Where to eat, stay and walk" tagline="Travel guide" post={{ id: "", title: tpl.name, url }}
      pin={{ id: "", title: "", description: "", alt_text: "" }} pins={[]} scheduleHref="" drafts={0} onSwitch={() => {}} onStyles={() => {}} />
  );
}

function Editor(p: Props & { onSwitch: (id: string) => void; onBrand: (b: string[]) => void; onStyles: (s: Style[]) => void; onSaved?: (v: Partial<Each>, at: string) => void;
  onOthers?: () => void; othersError?: boolean; onRetryOthers?: () => void }) {
  const [boxes, setBoxes] = useState<Box[]>(p.boxes);
  const [styleId, setStyleId] = useState(p.styleId);
  const [sel, setSel] = useState<number | null>(null);
  const [text, setText] = useState({ headline: p.headline, subline: p.subline, tagline: p.tagline });
  const [meta, setMeta] = useState({ title: p.pin.title, description: p.pin.description, alt_text: p.pin.alt_text });
  const [dirty, setDirty] = useState(false);
  const [upload, setUpload] = useState<string>();
  const [saveError, setSaveError] = useState<string>();
  const [guide, setGuide] = useState<{ x?: number; y?: number }>({});
  const [k, setK] = useState(0.4);
  const [tab, setTab] = useState<"design" | "photos" | "text">("design");
  const [source, setSource] = useState<"this" | "others" | "upload">("this");
  const [query, setQuery] = useState("");
  const [free, setFree] = useState(!!p.tpl); // a template is its layout: always unlocked
  const [bg, setBg] = useState<string>(); // background picked for upload, previewed before Save
  const [safe, setSafe] = useState(false);
  const [typing, setTyping] = useState<number | null>(null);
  const [sheet, setSheet] = useState(false); // phone only: the panel starts folded so the pin shows
  const [, rerender] = useState(0);
  const stage = useRef<HTMLDivElement>(null);
  const past = useRef<Box[][]>([]), future = useRef<Box[][]>([]);
  const drag = useRef<{ i: number; mode: string; x: number; y: number; b: Box } | null>(null);

  const style = p.styles.find((s) => s.id === styleId);
  const [fontPick, setFontPick] = useState<string>(); // brand font picked for upload (template editor), previewed before Save
  const brandUrl = p.tpl ? fontPick ?? p.tpl.font_url : style?.font_url;
  const base = style?.boxes.length ? style.boxes : FALLBACK;
  const edited = JSON.stringify(boxes) !== JSON.stringify(base);
  const photo = (b: Box) => b.src === "upload" ? upload : b.src || (p.photos.length ? p.photos[(b.n ?? 0) % p.photos.length] : undefined);
  const used = new Set(p.used);
  const b = sel !== null ? boxes[sel] : undefined;
  const swatches = p.brand.length ? p.brand : SWATCHES;

  useEffect(() => {
    const el = stage.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setK(el.clientWidth / W));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  useEffect(() => {
    if (!dirty) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  // Every edit bumps rev (read after a save to see if more edits came in) and edits (which restarts the autosave timer)
  const rev = useRef(0);
  const [edits, setEdits] = useState(0);
  const touch = () => { rev.current++; setDirty(true); setEdits((n) => n + 1); setSaveError(undefined); };
  const commit = (next: Box[], remember = true) => {
    if (remember) { past.current = [...past.current.slice(-49), boxes]; future.current = []; }
    setBoxes(next);
    touch();
  };
  const change = (patch: Partial<Box>, remember = true) => sel !== null && commit(boxes.map((x, i) => (i === sel ? { ...x, ...patch } : x)), remember);
  const undo = () => {
    const prev = past.current.pop();
    if (!prev) return;
    future.current.push(boxes); setBoxes(prev); setSel(null); touch(); rerender((n) => n + 1);
  };
  const redo = () => {
    const next = future.current.pop();
    if (!next) return;
    past.current.push(boxes); setBoxes(next); setSel(null); touch(); rerender((n) => n + 1);
  };
  const remove = (i: number) => { commit(boxes.filter((_, j) => j !== i)); setSel(null); };

  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement;
      if (!p.editable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName)) return;
      const mod = e.metaKey || e.ctrlKey;
      if (mod && e.key.toLowerCase() === "z") { e.preventDefault(); if (e.shiftKey) redo(); else undo(); return; }
      if (mod && e.key.toLowerCase() === "y") { e.preventDefault(); redo(); return; }
      if (sel === null) return;
      if (e.key === "Escape") { setSel(null); return; }
      const step = e.shiftKey ? 10 : 1;
      const d = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] }[e.key];
      if (d) { e.preventDefault(); change({ x: boxes[sel].x + d[0], y: boxes[sel].y + d[1] }); }
      if (free && (e.key === "Delete" || e.key === "Backspace")) { e.preventDefault(); remove(sel); }
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  });

  const down = (e: React.PointerEvent, i: number, mode: string) => {
    e.stopPropagation();
    setSel(i);
    if (!p.editable || typing === i) return;
    past.current = [...past.current.slice(-49), boxes]; future.current = [];
    drag.current = { i, mode, x: e.clientX, y: e.clientY, b: boxes[i] };
    (e.currentTarget as Element).setPointerCapture(e.pointerId);
  };
  const move = (e: React.PointerEvent) => {
    const d = drag.current;
    if (!d) return;
    const dx = (e.clientX - d.x) / k, dy = (e.clientY - d.y) / k;
    if (Math.abs(dx) + Math.abs(dy) < 1) return;
    const others = boxes.filter((_, j) => j !== d.i);
    const tol = e.altKey ? 0 : SNAP; // hold Alt to place freely
    const r = d.mode === "move"
      ? { ...d.b, ...snapMove({ ...d.b, x: d.b.x + dx, y: d.b.y + dy }, others, W, H, tol) }
      : snapResize(d.b, d.mode, dx, dy, others, W, H, tol);
    setGuide({ x: r.gx, y: r.gy });
    const patch = { x: r.x, y: r.y, w: r.w, h: r.h };
    setBoxes((all) => all.map((x, j) => (j === d.i ? { ...x, ...patch } : x)));
    touch();
  };
  const up = () => { drag.current = null; setGuide({}); };

  const pickStyle = (id: string) => {
    if (id === styleId) return;
    if (edited && !confirm("Switch template? Your layout edits on this pin are replaced by the new template.")) return;
    const s = p.styles.find((x) => x.id === id);
    commit(s?.boxes.length ? s.boxes : FALLBACK);
    setStyleId(id);
    setSel(null);
  };
  const shuffle = () => {
    const pool = p.styles.filter((s) => s.id !== styleId);
    if (pool.length) pickStyle(pool[Math.floor(Math.random() * pool.length)].id);
  };
  const reset = () => { if (confirm("Undo every layout edit on this pin and go back to the template?")) { commit(base); setSel(null); } };
  const add = (x: Box) => { commit([...boxes, x]); setSel(boxes.length); };
  const order = (dir: -1 | 1) => {
    if (sel === null || sel + dir < 0 || sel + dir >= boxes.length) return;
    const next = [...boxes];
    [next[sel], next[sel + dir]] = [next[sel + dir], next[sel]];
    commit(next);
    setSel(sel + dir);
  };
  /** Puts a photo on the selected photo box, or on the first one when something else is selected. */
  const usePhoto = (src: string) => {
    const i = b?.kind === "image" ? sel! : boxes.findIndex((x) => x.kind === "image");
    if (i < 0) return add({ kind: "image", x: 250, y: 500, w: 500, h: 500, src, radius: 24 });
    commit(boxes.map((x, j) => (j === i ? { ...x, src, pos: undefined } : x)));
    setSel(i);
  };
  const setColour = (c: string) => b?.kind === "panel" ? change({ fill: withAlpha(c, alpha(b.fill)) }) : change({ color: c });
  const saveBrand = async () => {
    const c = hex(b?.kind === "panel" ? b.fill : b?.color);
    try { p.onBrand(await addBrandColor(c)); } catch { alert("Could not save the colour. Is migration 0006 applied?"); }
  };
  const [busy, setBusy] = useState<"" | "template" | "alt">("");
  const saveTemplate = async () => {
    const name = prompt("Name the new template", `${style?.name ?? "Plain"} (edited)`);
    if (!name) return;
    // A template fills photo slots from each article: chosen photos become slots in order
    let slot = 0;
    const layout = boxes.map((x) => x.kind !== "image" ? x : { ...x, src: undefined, pos: undefined, n: x.src ? slot++ : x.n ?? slot++ });
    setBusy("template");
    const r = await saveAsTemplate(name, JSON.stringify(layout), styleId);
    setBusy("");
    if (!r.style) return alert(r.error ?? "Could not save the template.");
    p.onStyles([...p.styles, r.style]);
    setStyleId(r.style.id); // this pin now follows it; Save keeps that
    touch();
  };
  const altPhoto = (() => { const img = b?.kind === "image" ? b : boxes.find((x) => x.kind === "image"); return img ? photo(img) : undefined; })();
  const writeAlt = async () => {
    if (!altPhoto) return;
    setBusy("alt");
    const r = await altFromPhoto(p.post.id, altPhoto);
    setBusy("");
    if (!r.text) return alert(r.error ?? "Gemini could not describe the photo.");
    setMeta((m) => ({ ...m, alt_text: r.text! }));
    touch();
  };
  const del = (e: React.MouseEvent, current: boolean) => {
    if (!confirm(dirty && !current ? "Delete that pin? Your unsaved changes to this pin are lost." : "Delete this pin? This can’t be undone.")) e.preventDefault();
  };
  const [dupping, setDupping] = useState<string | null>(null); // Gemini writes the copy's words: a few seconds
  useEffect(() => setDupping(null), [p.pins]); // the server's answer (new pin or error) brings a fresh pin list
  // Save stays on the page: the pin is written and the editor keeps its state, nothing is reloaded.
  // Autosave calls the same thing 1.5 s after the last edit; Save does it at once.
  const form = useRef<HTMLFormElement>(null);
  const inFlight = useRef(false), again = useRef(false);
  const [saving, setSaving] = useState(false);
  const saveNow = async (fd?: FormData) => {
    if (inFlight.current || !form.current) { again.current = true; return; } // one save at a time; the newer edits follow
    inFlight.current = true; setSaving(true); setSaveError(undefined);
    const at = rev.current, sent = boxes;
    let r: Awaited<ReturnType<typeof savePin>>;
    try { r = await savePin(fd ?? new FormData(form.current)); } catch { r = { error: "Couldn’t reach the server. Check your connection; it saves again with your next change, or press Save." }; }
    inFlight.current = false; setSaving(false);
    if (r.error || !r.stamp) { setSaveError(r.error ?? "Save failed. Press Save again."); return; }
    const photo = r.photo, settled = at === rev.current; // settled: no edit came in while saving
    const fix = (bs: Box[]) => bs.map((b) => (b.src === "upload" ? { ...b, src: photo } : b));
    if (photo) { const f = form.current?.querySelector<HTMLInputElement>("#pin-photo"); if (f) f.value = ""; setUpload(undefined); }
    if (settled) { if (r.boxes) setBoxes(r.boxes); else if (photo) setBoxes(fix); setDirty(false); } else if (photo) setBoxes(fix);
    p.onSaved?.({ boxes: r.boxes ?? fix(sent), photos: photo ? [...p.photos, photo] : p.photos, styleId, ...text, pin: { ...p.pin, ...meta } }, r.stamp);
    if (again.current || !settled) { again.current = false; setEdits((n) => n + 1); } // saves what came in meanwhile, with the current values
  };
  useEffect(() => {
    if (!dirty || p.tpl || !p.editable || saveError) return; // after an error, the next edit or Save tries again
    const t = setTimeout(() => void saveNow(), 1500);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [edits, dirty]);
  const leave = (e: React.MouseEvent) => { if (dirty && !confirm("Leave without saving? Your changes to this pin are lost.")) e.preventDefault(); };

  const words = (t: Box) => t.kind === "text" ? t.text ?? "" : t.kind === "headline" || t.kind === "subline" || t.kind === "tagline" ? text[t.kind] : p.host;
  const typeable = (t: Box) => t.kind === "headline" || t.kind === "subline" || t.kind === "tagline" || t.kind === "text";

  // Readability: each text box against what lies under its centre (the topmost shape, else the photo's average colour)
  const avg = useAverages([...new Set(boxes.filter((x) => x.kind === "image").map(photo).filter((x): x is string => !!x && !x.startsWith("blob:")))]);
  const warnings = boxes.flatMap((t, i) => {
    if (!isText(t) || !words(t)) return [];
    const cx = t.x + t.w / 2, cy = t.y + t.h / 2;
    let bg: RGBA | null = [255, 255, 255, 1];
    for (const u of boxes.slice(0, i)) {
      if (cx < u.x || cx > u.x + u.w || cy < u.y || cy > u.y + u.h) continue;
      if (u.kind === "panel") { const f = parse(u.fill ?? "#ffffff"); bg = f && bg ? over(f, bg) : null; }
      if (u.kind === "image") { const src = photo(u); bg = src ? avg[src] ?? null : [233, 234, 238, 1]; }
    }
    const fg = parse(t.color ?? "#111827");
    if (!bg || !fg) return [];
    const r = ratio(fg, bg), large = (t.size ?? 64) >= 48;
    const light = fg[0] + fg[1] + fg[2] > 380;
    return r < (large ? 3 : 4.5) ? [`${label(boxes, i)} is hard to read (${r.toFixed(1)}:1). Try ${light ? "a darker shape behind it" : "white text"}.`] : [];
  });

  const editText = typing !== null ? boxes[typing] : undefined;
  const fitted = editText ? fitText(words(editText) || " ", editText.w, editText.h, editText.size ?? 64, Math.min(editText.min ?? 28, editText.size ?? 64), measureBox(editText)).size : 0;
  const shadow = !b?.shadow ? "none" : OFFSET.test(b.shadow) ? "offset" : "soft";
  const filtered = (p.others ?? []).filter((o) => o.title.toLowerCase().includes(query.trim().toLowerCase()));

  const thumb = (s: { boxes: Box[]; background_url: string | null }, w: number) => (
    <span className="tpl" style={{ width: w, height: w * 1.5 }}>
      <span style={{ width: W, height: H, transform: `scale(${w / W})`, transformOrigin: "0 0", position: "absolute", left: 0, top: 0 }}>
        <PinLayout boxes={s.boxes.length ? s.boxes : FALLBACK} photo={photo} background={s.background_url ?? undefined} text={words} />
      </span>
    </span>
  );
  const photoGrid = (list: string[]) => (
    <div className="picker">
      {list.map((u) => (
        <button key={u} type="button" onClick={() => usePhoto(u)} aria-pressed={!!b && b.kind === "image" && photo(b) === u}
          className={used.has(u) ? "used" : undefined} title={used.has(u) ? "Already on another pin" : undefined}>
          <img src={u} alt="" loading="lazy" />
          {used.has(u) ? <span className="badge">Used</span> : null}
        </button>
      ))}
    </div>
  );

  return (<>
    {p.tpl ? null : <form id="delpin" action={deletePin} hidden><input type="hidden" name="post_id" value={p.post.id} /><input type="hidden" name="keep" value={p.pin.id} /></form>}
    {p.tpl ? null : <form id="duppin" action={duplicate} hidden><input type="hidden" name="post_id" value={p.post.id} /></form>}
    <form ref={form} action={p.tpl ? saveTemplateForm : saveNow} className={`pinstudio${p.tpl ? " tplmode" : ""}`}>
      {brandUrl ? <style>{`@font-face{font-family:"Brand font";src:url(${JSON.stringify(brandUrl)})}`}</style> : null}
      <input type="hidden" name="pin_id" value={p.pin.id} />
      <input type="hidden" name="post_id" value={p.post.id} />
      <input type="hidden" name="template_id" value={p.tpl ? p.tpl.id : styleId} />
      {dirty || p.tpl ? <input type="hidden" name="boxes" value={JSON.stringify(boxes)} /> : null}
      {p.tpl ? <input type="hidden" name="back" value={p.tpl.id ? `/templates/${p.tpl.id}` : "/templates"} /> : null}
      <input type="file" id="pin-photo" name="photo" accept=".png,.jpg,.jpeg,.webp" hidden
        onChange={(e) => { const f = e.target.files?.[0]; if (f) { setUpload(URL.createObjectURL(f)); usePhoto("upload"); } }} />

      <header className="studio-bar">
        <Link href={p.tpl ? "/templates" : "/posts"} className="back" onClick={leave}><Icon name="left" size={16} />{p.tpl ? "Templates" : "Posts"}</Link>
        {p.tpl ? (
          <div className="grow row" style={{ gap: 12 }}>
            <h1 className="sr">{p.tpl.id ? `Edit template ${p.tpl.name}` : "New template"}</h1>
            <input name="name" required maxLength={80} defaultValue={p.tpl.name} placeholder="Template name" aria-label="Template name" onChange={touch} style={{ flex: "1 1 220px", fontWeight: 700 }} />
            <label className="row small" style={{ gap: 6 }}><input type="checkbox" name="active" defaultChecked={p.tpl.active} onChange={touch} />Use for new pins</label>
          </div>
        ) : (
          <div className="grow">
            <h1 className="ellipsis">{p.post.title}</h1>
            <a className="small muted" href={p.post.url} target="_blank" rel="noreferrer">{p.host}</a>
          </div>
        )}
        {saveError ? <span className="save-state dirty" role="alert">{saveError}</span>
          : <span className={`save-state${dirty ? " dirty" : ""}`} role="status">{!p.editable ? "Scheduled: unschedule it to edit or delete" : saving ? "Saving…" : dirty ? (p.tpl ? "Unsaved changes" : "Changes not saved yet") : "All changes saved"}</span>}
        <button type="button" className="btn icon" onClick={undo} disabled={!past.current.length} aria-label="Undo" title="Undo (Ctrl/⌘ Z)"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"><path d="M9 14 4 9l5-5M4 9h11a5 5 0 0 1 0 10h-3" /></svg></button>
        <button type="button" className="btn icon" onClick={redo} disabled={!future.current.length} aria-label="Redo" title="Redo (Ctrl/⌘ Shift Z)"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"><path d="m15 14 5-5-5-5M20 9H9a5 5 0 0 0 0 10h3" /></svg></button>
        <Submit className="btn dark" pending="Saving…" disabled={!p.editable || (!dirty && !!p.tpl?.id)}>{p.tpl && !p.tpl.id ? "Add template" : "Save"}</Submit>
        {p.tpl ? null : <button type="submit" form="delpin" name="pin_id" value={p.pin.id} className="btn icon danger" disabled={!p.editable}
          aria-label="Delete this pin" title={p.editable ? "Delete this pin" : "Unschedule this pin first to delete it"} onClick={(e) => del(e, true)}><Icon name="trash" size={18} /></button>}
        {p.tpl ? null : <Link className="btn primary" href={p.scheduleHref} onClick={leave}>Schedule {p.drafts} {p.drafts === 1 ? "pin" : "pins"}<Icon name="right" size={18} /></Link>}
      </header>

      {p.tpl ? null : <nav className="studio-rail" aria-label="Pins of this article">
        {/* Drafts first, newest on top, then scheduled and published pins folded away */}
        {(() => {
          const item = (x: (typeof p.pins)[number]) => { const i = p.pins.indexOf(x); return (
          <div key={x.id} className="rail-item">
          <Link href={x.href} onClick={(e) => { e.preventDefault(); if (x.id !== p.pin.id && (!dirty || confirm("Leave without saving? Your changes to this pin are lost."))) p.onSwitch(x.id); }} aria-current={x.id === p.pin.id ? "page" : undefined}>
            <img src={x.src} alt={`Pin ${i + 1}`} />
            <span><strong>Pin {i + 1}</strong><br />{x.status}</span>
          </Link>
          <button type="submit" form="duppin" name="pin_id" value={x.id} className="rail-del rail-dup" aria-label={`Duplicate pin ${i + 1}`} title="Duplicate with new words"
            // not `disabled` while busy: disabling the button inside its own click cancels the submit; a second click is just ignored
            aria-disabled={dupping !== null} aria-busy={dupping === x.id} onClick={(e) => { if (dupping !== null) { e.preventDefault(); return; } leave(e); if (!e.defaultPrevented) setDupping(x.id); }}>{dupping === x.id ? "…" : <Icon name="copy" size={14} />}</button>
          {x.status === "Draft" ? <button type="submit" form="delpin" name="pin_id" value={x.id} className="rail-del" aria-label={`Delete pin ${i + 1}`} title="Delete this pin"
            onClick={(e) => del(e, x.id === p.pin.id)}><Icon name="trash" size={14} /></button> : null}
          </div>); };
          const group = (word: string) => p.pins.filter((x) => x.status.startsWith(word));
          return <>
            {group("Draft").reverse().map(item)}
            <Submit className="btn sm new" formAction={addVariation} pending="Writing…" formNoValidate onClick={(e) => leave(e)}>+ New pin</Submit>
            {["Scheduled", "Published"].map((w) => group(w).length ? (
              <details key={w} open={group(w).some((x) => x.id === p.pin.id)}>
                <summary>{w} ({group(w).length})</summary>
                <div>{group(w).map(item)}</div>
              </details>
            ) : null)}
          </>;
        })()}
      </nav>}

      <main className="studio-canvas">
        <div className="textbar-slot">{isText(b) && p.editable ? (
          <div className="textbar" role="toolbar" aria-label={`${label(boxes, sel!)} text`}>
            <select value={fontKey(b!)} onChange={(e) => change({ font: e.target.value as Box["font"] })} aria-label="Font" style={{ fontFamily: fontOf(b!).family }}>
              {GROUPS.map((g) => {
                const keys = (Object.keys(FONTS) as (keyof typeof FONTS)[]).filter((f) => FONTS[f].group === g && (f !== "brand" || brandUrl || b!.font === "brand"));
                return keys.length ? <optgroup key={g} label={g === "Brand" ? "Your template" : g}>
                  {keys.map((f) => <option key={f} value={f} style={{ fontFamily: FONTS[f].family }}>{FONT_NAMES[f]}{f === "brand" && !brandUrl ? " (none uploaded)" : ""}</option>)}
                </optgroup> : null;
              })}
            </select>
            <button type="button" aria-label="Smaller" onClick={() => change({ size: Math.max(16, (b!.size ?? 64) - 4) })}>−</button>
            <span className="num" aria-label="Size">{b!.size ?? 64}</span>
            <button type="button" aria-label="Larger" onClick={() => change({ size: Math.min(240, (b!.size ?? 64) + 4) })}>+</button>
            <input type="color" value={hex(b!.color)} onChange={(e) => change({ color: e.target.value })} aria-label="Text colour" />
            {(["left", "center", "right"] as const).map((a) => (
              <button key={a} type="button" aria-pressed={(b!.align ?? "left") === a} aria-label={`Align ${a}`} onClick={() => change({ align: a })}>
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"><path d={a === "left" ? "M4 6h16M4 12h10M4 18h14" : a === "center" ? "M4 6h16M7 12h10M5 18h14" : "M4 6h16M10 12h10M6 18h14"} /></svg>
              </button>
            ))}
            {700 in fontOf(b!).files && 400 in fontOf(b!).files ? <button type="button" aria-pressed={b!.weight === 700} onClick={() => change({ weight: b!.weight === 700 ? 400 : 700 })}><strong>B</strong></button> : null}
            <button type="button" aria-pressed={!!b!.upper} onClick={() => change({ upper: !b!.upper })} aria-label="Capitals">AA</button>
          </div>
        ) : null}</div>

        <div ref={stage} className="stage" onPointerDown={() => { setSel(null); setTyping(null); }}>
          <div style={{ width: W, height: H, transform: `scale(${k})`, transformOrigin: "0 0", position: "absolute", left: 0, top: 0 }}>
            <PinLayout boxes={boxes} photo={photo} background={(p.tpl ? bg ?? p.tpl.background_url : style?.background_url) ?? undefined} text={(x) => (typing !== null && x === boxes[typing] ? "" : words(x))} />
            {boxes.map((x, i) => (
              <div key={i} className={`hit${sel === i ? " on" : ""}`} title={label(boxes, i)}
                style={{ left: x.x, top: x.y, width: x.w, height: x.h, outlineWidth: 2 / k, outlineOffset: 1 / k }}
                onPointerDown={(e) => down(e, i, "move")} onPointerMove={move} onPointerUp={up}
                onDoubleClick={() => { if (p.editable && typeable(x)) setTyping(i); }}>
                {sel === i && p.editable && typing !== i ? HANDLES.map((h) => (
                  <span key={h} className={`grip ${h}`} style={{ width: 18 / k, height: 18 / k, margin: -9 / k, borderWidth: 2 / k }}
                    onPointerDown={(e) => down(e, i, h)} onPointerMove={move} onPointerUp={up} />
                )) : null}
              </div>
            ))}
            {editText ? (
              <textarea autoFocus onFocus={(e) => e.currentTarget.setSelectionRange(e.currentTarget.value.length, e.currentTarget.value.length)} aria-label={`Type the ${NAMES[editText.kind].toLowerCase()}`} value={words(editText)}
                maxLength={editText.kind === "headline" ? 80 : editText.kind === "tagline" ? 40 : 100}
                onChange={(e) => { const v = e.target.value.replace(/\n/g, " "); if (editText.kind === "text") change({ text: v }, false); else { setText({ ...text, [editText.kind]: v }); touch(); } }}
                onBlur={() => setTyping(null)} onKeyDown={(e) => { if (e.key === "Enter" || e.key === "Escape") { e.preventDefault(); setTyping(null); } }}
                onPointerDown={(e) => e.stopPropagation()}
                className="ontype" style={{
                  left: editText.x, top: editText.y, width: editText.w, height: editText.h, fontSize: fitted, fontFamily: fontOf(editText).family,
                  fontStyle: fontOf(editText).italic ? "italic" : "normal", fontWeight: fontOf(editText).weight, color: editText.color ?? "#111827",
                  textAlign: editText.align ?? "left", textTransform: editText.upper ? "uppercase" : "none", outlineWidth: 3 / k,
                }} />
            ) : null}
            {guide.x !== undefined ? <div className="guide" style={{ left: guide.x - 1 / k, top: 0, width: 2 / k, height: H }} /> : null}
            {guide.y !== undefined ? <div className="guide" style={{ top: guide.y - 1 / k, left: 0, height: 2 / k, width: W }} /> : null}
            {safe ? <><div className="safe" style={{ borderWidth: 3 / k }} /><div className="safe-ui"><span style={{ fontSize: 26 }}>Pinterest buttons</span></div></> : null}
          </div>
        </div>

        <div className="stage-foot">
          <span className="small muted hide-s">{p.editable ? "Double-click words to type. Drag to move, handles resize, Alt places freely." : "Scheduled pins are locked. Remove them from the calendar to edit."}</span>
          <button type="button" className="btn sm" aria-pressed={safe} onClick={() => setSafe(!safe)}>Safe area</button>
        </div>
      </main>

      <aside className={`studio-panel${sheet ? "" : " closed"}`}>
        <button type="button" className="sheet-handle" onClick={() => setSheet(!sheet)} aria-expanded={sheet}>{sheet ? "Hide panel" : "Edit pin"}</button>
        <div className="tabs" role="tablist" aria-label="Editor panels" hidden={!!p.tpl}>
          {([["design", "Design"], ["photos", "Photos"], ["text", "Pinterest text"]] as const).map(([v, t]) => (
            <button key={v} type="button" role="tab" aria-selected={tab === v} onClick={() => setTab(v)}>{t}</button>
          ))}
        </div>

        <fieldset className="panel-body" disabled={!p.editable}>
          <div hidden={tab !== "design"} className="stack" style={{ gap: 22 }}>
            {warnings.length ? <div className="notice warn small" role="status">{warnings.map((w) => <span key={w}>{w}<br /></span>)}</div> : null}

            {p.tpl ? (
              <section className="stack" style={{ gap: 12 }}>
                <h2>Background and font</h2>
                <label className="lbl">Background <span className="muted">PNG or JPG, 1000 × 1500. A Canva design without its photo and text works well.{p.tpl.background_url ? " One is uploaded; choose a file to replace it." : ""}</span>
                  <input type="file" name="background" accept=".png,.jpg,.jpeg" onChange={(e) => { const f = e.target.files?.[0]; setBg(f ? URL.createObjectURL(f) : undefined); touch(); }} />
                </label>
                <label className="lbl">Brand font <span className="muted">TTF, OTF or WOFF. Pick it as “Brand font” in a text box’s font list.{p.tpl.font_url ? " One is uploaded." : ""}</span>
                  <input type="file" name="font" accept=".ttf,.otf,.woff" onChange={(e) => { const f = e.target.files?.[0]; setFontPick(f ? URL.createObjectURL(f) : undefined); touch(); }} />
                </label>
              </section>
            ) : <section className="stack" style={{ gap: 10 }}>
              <div className="row between">
                <h2>Template</h2>
                <span className="small muted">{style?.name ?? "Plain"}{edited ? " · edited" : ""}</span>
              </div>
              <div className="tpls">
                {[{ id: "", name: "Plain", boxes: FALLBACK, background_url: null }, ...p.styles].map((s) => (
                  <button key={s.id} type="button" aria-pressed={styleId === s.id} onClick={() => pickStyle(s.id)} title={s.name}>
                    {thumb(s, 72)}
                    <span className="small ellipsis">{s.name}</span>
                  </button>
                ))}
              </div>
              <div className="row" style={{ gap: 6 }}>
                <button type="button" className="btn sm" onClick={shuffle} disabled={p.styles.length < 2}>Shuffle look</button>
                <button type="button" className="btn sm" onClick={reset} disabled={!edited}>Reset to template</button>
                <button type="button" className="btn sm" onClick={saveTemplate} disabled={busy !== ""}>{busy === "template" ? "Saving…" : "Save as template"}</button>
                <Submit className="btn sm" formAction={applyStyleToAll} pending="Applying…"
                  onClick={(e) => { if (!confirm(`Use “${style?.name ?? "Plain"}” on every unscheduled pin of this article? Their own layout edits are replaced.`)) e.preventDefault(); }}>Apply to all pins</Submit>
              </div>
            </section>}

            {b ? (
              <section className="stack props" style={{ gap: 14 }}>
                <div className="row between">
                  <h2>{label(boxes, sel!)}</h2>
                  {free ? (
                    <span className="row" style={{ gap: 4 }}>
                      <button type="button" className="btn sm" onClick={() => order(1)}>Forward</button>
                      <button type="button" className="btn sm" onClick={() => order(-1)}>Back</button>
                      <button type="button" className="btn sm" onClick={() => add({ ...b, x: b.x + 30, y: b.y + 30 })}>Duplicate</button>
                      <button type="button" className="btn sm danger" onClick={() => remove(sel!)}>Delete</button>
                    </span>
                  ) : null}
                </div>

                {b.kind !== "image" ? (
                  <div className="stack" style={{ gap: 8 }}>
                    <span className="lbl">Colour</span>
                    <div className="swatches">
                      {swatches.map((c) => <button key={c} type="button" style={{ background: c }} aria-label={c} aria-pressed={hex(b.kind === "panel" ? b.fill : b.color) === c} onClick={() => setColour(c)} />)}
                      <input type="color" value={hex(b.kind === "panel" ? b.fill : b.color)} onChange={(e) => setColour(e.target.value)} aria-label="Pick any colour" />
                      <button type="button" className="btn sm ghost" onClick={saveBrand} title="Keep this colour for every pin">Save to brand</button>
                    </div>
                  </div>
                ) : null}

                {isText(b) ? (
                  <label className="lbl">Letter spacing <span className="muted">{Math.round((b.spacing ?? 0) * 100)}</span>
                    <input type="range" min={-5} max={30} value={Math.round((b.spacing ?? 0) * 100)} onChange={(e) => change({ spacing: +e.target.value / 100 }, false)} onPointerDown={() => change({}, true)} />
                  </label>
                ) : null}

                {isText(b) ? (
                  <div className="stack" style={{ gap: 8 }}>
                    <label className="lbl">Outline <span className="muted">{b.stroke ?? 0}</span>
                      <input type="range" min={0} max={20} value={b.stroke ?? 0} onChange={(e) => change({ stroke: +e.target.value || undefined }, false)} onPointerDown={() => change({}, true)} />
                    </label>
                    {b.stroke ? <input type="color" value={hex(b.strokeColor ?? "#111827")} onChange={(e) => change({ strokeColor: e.target.value })} aria-label="Outline colour" /> : null}
                  </div>
                ) : null}

                {b.kind === "panel" ? (
                  <>
                    <label className="lbl">Transparency <span className="muted">{Math.round((1 - alpha(b.fill)) * 100)}%</span>
                      <input type="range" min={0} max={90} value={Math.round((1 - alpha(b.fill)) * 100)} onChange={(e) => change({ fill: withAlpha(hex(b.fill), 1 - +e.target.value / 100) }, false)} onPointerDown={() => change({}, true)} />
                    </label>
                    <label className="lbl">Shadow
                      <select value={shadow} onChange={(e) => change({ shadow: e.target.value === "none" ? undefined : e.target.value === "offset" ? "16px 16px 0 #1f4d4a" : "0 16px 40px rgba(0,0,0,0.28)" })}>
                        <option value="none">None</option><option value="offset">Offset block</option><option value="soft">Soft</option>
                      </select>
                    </label>
                  </>
                ) : null}

                {b.kind === "panel" || b.kind === "image" ? (
                  <label className="lbl">Corners <span className="muted">{b.radius ?? 0}</span>
                    <input type="range" min={0} max={300} value={b.radius ?? 0} onChange={(e) => change({ radius: +e.target.value }, false)} onPointerDown={() => change({}, true)} />
                  </label>
                ) : null}

                {b.kind === "image" && p.tpl ? (
                  <label className="lbl">Photo slot <span className="muted">which of the article’s photos fills this box</span>
                    <select value={b.n ?? 0} onChange={(e) => change({ n: +e.target.value, src: undefined })}>
                      {[0, 1, 2, 3, 4, 5].map((n) => <option key={n} value={n}>{["1st", "2nd", "3rd", "4th", "5th", "6th"][n]} photo{n ? "" : " (the pin’s own)"}</option>)}
                    </select>
                  </label>
                ) : null}

                {b.kind === "image" && photo(b) && !p.tpl ? (
                  <div className="stack" style={{ gap: 8 }}>
                    <span className="lbl">Focus <span className="muted">click the part of the photo to keep in view</span></span>
                    <button type="button" className="focus" aria-label="Set the photo's focus point"
                      onClick={(e) => { const r = e.currentTarget.getBoundingClientRect(); change({ pos: `${Math.round((e.clientX - r.left) / r.width * 100)}% ${Math.round((e.clientY - r.top) / r.height * 100)}%` }); }}>
                      <img src={photo(b)} alt="" />
                      <span className="dot" style={{ left: (b.pos ?? "50% 50%").split(" ")[0], top: (b.pos ?? "50% 50%").split(" ")[1] }} />
                    </button>
                    <button type="button" className="btn sm" onClick={() => setTab("photos")}>Change photo</button>
                  </div>
                ) : null}
              </section>
            ) : <p className="small muted">Click anything on the pin to change it.</p>}

            <section className="stack" style={{ gap: 6 }}>
              <div className="row between">
                <h2>Layers</h2>
                {p.tpl ? null : <label className="row small" style={{ gap: 6 }}><input type="checkbox" checked={free} onChange={(e) => setFree(e.target.checked)} />Unlock layout</label>}
              </div>
              <div className="layers">
                {boxes.map((_, i) => i).reverse().map((i) => (
                  <button key={i} type="button" aria-pressed={sel === i} onClick={() => setSel(i)}>{label(boxes, i)}</button>
                ))}
              </div>
              {free ? (
                <div className="row" style={{ gap: 6 }}>
                  <button type="button" className="btn sm" onClick={() => add({ kind: "panel", x: 250, y: 600, w: 500, h: 300, fill: "#ffffff", radius: 40 })}>+ Shape</button>
                  <button type="button" className="btn sm" onClick={() => add({ kind: "image", x: 250, y: 500, w: 500, h: 500, n: 0, radius: 24 })}>+ Photo</button>
                  {(["subline", "tagline", "url"] as const).filter((x) => !boxes.some((y) => y.kind === x)).map((x) => (
                    <button key={x} type="button" className="btn sm" onClick={() => add({ kind: x, x: 100, y: 1300, w: 800, h: 80, size: 40, color: "#ffffff" })}>+ {NAMES[x]}</button>
                  ))}
                  <button type="button" className="btn sm" onClick={() => add({ kind: "text", text: "Your words", x: 100, y: 1200, w: 800, h: 80, size: 40, color: "#ffffff" })}>+ Text</button>
                </div>
              ) : <p className="small muted">The template sets the elements. Unlock to add, remove or reorder them.</p>}
            </section>
          </div>

          <div hidden={tab !== "photos"} className="stack" style={{ gap: 14 }}>
            <p className="small muted">{b?.kind === "image" ? `Changing ${label(boxes, sel!)}.` : "Changes the first photo. Click a photo on the pin to choose another."}</p>
            <div className="seg" role="tablist" aria-label="Photo source">
              <button type="button" role="tab" aria-selected={source === "this"} onClick={() => setSource("this")}>This article · {p.photos.length}</button>
              <button type="button" role="tab" aria-selected={source === "others"} onClick={() => { setSource("others"); p.onOthers?.(); }}>Other articles</button>
              <button type="button" role="tab" aria-selected={source === "upload"} onClick={() => setSource("upload")}>Upload</button>
            </div>
            {source === "this" ? (p.photos.length ? photoGrid(p.photos) : <p className="small muted">No photos were found on this article. Pick one from another article or upload one.</p>) : null}
            {source === "others" && !p.others ? (
              p.othersError
                ? <p className="small muted" role="alert">Couldn’t load the other articles’ photos. <button type="button" className="btn sm" onClick={p.onRetryOthers}>Try again</button></p>
                : <p className="small muted" role="status">Loading photos from your other articles…</p>
            ) : null}
            {source === "others" && p.others ? (
              <>
                <label className="searchbox"><Icon name="search" size={18} /><input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search articles" aria-label="Search articles" /></label>
                {filtered.slice(0, 25).map((o) => (
                  <details key={o.id} className="group" open={!!query}>
                    <summary><strong>{o.title}</strong> <span className="muted">· {o.photos.length}</span></summary>
                    {photoGrid(o.photos)}
                  </details>
                ))}
                {!filtered.length ? <p className="small muted">No article matches “{query}”.</p> : null}
                {filtered.length > 25 ? <p className="small muted">Showing 25 of {filtered.length}. Search to narrow it down.</p> : null}
              </>
            ) : null}
            {source === "upload" ? (
              <label htmlFor="pin-photo" className="drop">
                {upload ? <img src={upload} alt="" /> : <Icon name="upload" size={24} />}
                <span><strong>Choose a photo</strong><br /><span className="small muted">PNG, JPG or WebP, up to 4 MB. It joins this article’s photos when you save.</span></span>
              </label>
            ) : null}
            <p className="small muted">Photos marked Used are already on another pin. Pinterest favours fresh images.</p>
          </div>

          <div hidden={tab !== "text"} className="stack" style={{ gap: 16 }}>
            <label className="lbl"><span className="lbl-head"><span>Headline on the pin</span>{count(text.headline.length, 80, 40)}</span>
              <input name="headline" maxLength={80} value={text.headline} onChange={(e) => { setText({ ...text, headline: e.target.value }); touch(); }} />
            </label>
            <label className="lbl"><span className="lbl-head"><span>Subline</span>{count(text.subline.length, 100)}</span>
              <input name="subline" maxLength={100} value={text.subline} onChange={(e) => { setText({ ...text, subline: e.target.value }); touch(); }} />
            </label>
            <label className="lbl"><span className="lbl-head"><span>Tagline <span className="muted">shown only by templates with a tagline</span></span>{count(text.tagline.length, 40, 25)}</span>
              <input name="tagline" maxLength={40} value={text.tagline} onChange={(e) => { setText({ ...text, tagline: e.target.value }); touch(); }} />
            </label>
            <label className="lbl"><span className="lbl-head"><span>Pinterest title <span className="muted">main keyword first</span></span>{count(meta.title.length, 100)}</span>
              <input name="title" maxLength={100} value={meta.title} onChange={(e) => { setMeta({ ...meta, title: e.target.value }); touch(); }} />
            </label>
            <label className="lbl"><span className="lbl-head"><span>Description</span>{count(meta.description.length, 500)}</span>
              <textarea name="description" rows={5} maxLength={500} value={meta.description} onChange={(e) => { setMeta({ ...meta, description: e.target.value }); touch(); }} />
            </label>
            <label className="lbl"><span className="lbl-head"><span>Alt text <span className="muted">describes the photo</span></span>{count(meta.alt_text.length, 500)}</span>
              <textarea name="alt_text" rows={3} maxLength={500} value={meta.alt_text} onChange={(e) => { setMeta({ ...meta, alt_text: e.target.value }); touch(); }} />
            </label>
            <div className="row" style={{ gap: 8, marginTop: -6 }}>
              <button type="button" className="btn sm" onClick={writeAlt} disabled={busy !== "" || !altPhoto || altPhoto.startsWith("blob:")}>
                <Icon name="spark" size={16} />{busy === "alt" ? "Looking at the photo…" : "Write alt text from the photo"}
              </button>
              {altPhoto?.startsWith("blob:") ? <span className="small muted">Save first to use an uploaded photo.</span> : null}
            </div>
            <label className="lbl"><span className="lbl-head"><span>Rewrite with Gemini <span className="muted">optional: how to change it</span></span></span>
              <input name="hint" maxLength={200} placeholder="e.g. more playful, mention the train ride, shorter title" />
            </label>
            <div className="row" style={{ gap: 6, marginTop: -6 }}>
              <Submit className="btn sm" formAction={regenerate} pending="Rewriting…" onClick={(e) => { if (dirty && !confirm("Rewrite this pin’s words? Unsaved changes are lost.")) e.preventDefault(); }}><Icon name="spark" size={16} />Rewrite this pin</Submit>
              <Submit className="btn sm" formAction={regenerateAll} pending="Rewriting all…" onClick={(e) => { if (!confirm("Rewrite the words of every unscheduled pin of this article?")) e.preventDefault(); }}>Rewrite all pins</Submit>
            </div>
          </div>
        </fieldset>
      </aside>
    </form>
  </>
  );
}
