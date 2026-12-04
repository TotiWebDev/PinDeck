"use client";
import "@fontsource/fraunces/800.css";
import "@fontsource/permanent-marker/400.css";
import "@fontsource/playfair-display/700-italic.css";
import { useEffect, useRef, useState } from "react";
import type { Box } from "@/lib/db.ts";
import { FALLBACK, FONTS, H, PinLayout, W } from "@/components/PinLayout.tsx";
import { Icon } from "@/components/Icon.tsx";

type Style = { id: string; name: string; boxes: Box[]; background_url: string | null };
type Props = {
  formId: string; editable: boolean; styles: Style[]; styleId: string; boxes: Box[];
  photos: string[]; headline: string; subline: string; host: string;
};

const SWATCHES = ["#ffffff", "#111827", "#1f4d4a", "#3d8f95", "#c07f86", "#b8336a", "#f4f1ec", "#e8c26a"];
const NAMES: Record<Box["kind"], string> = { image: "Photo", headline: "Headline", subline: "Subline", url: "Website", panel: "Shape" };
const FONT_NAMES: Record<keyof typeof FONTS, string> = { sans: "Clean sans", soft: "Soft serif", marker: "Marker", serif: "Italic serif" };
const OFFSET = /^\s*-?[\d.]+px\s+-?[\d.]+px\s+0(px)?\s+/;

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

/** Canva-style editor: drag and resize every element of the pin, change sizes, fonts, colours and photos. Saves with the pin form. */
export function PinBuilder(p: Props) {
  const [boxes, setBoxes] = useState<Box[]>(p.boxes);
  const [styleId, setStyleId] = useState(p.styleId);
  const [sel, setSel] = useState<number | null>(null);
  const [text, setText] = useState({ headline: p.headline, subline: p.subline });
  const [dirty, setDirty] = useState(false);
  const [upload, setUpload] = useState<string>();
  const [guide, setGuide] = useState({ v: false, h: false });
  const [k, setK] = useState(0.4);
  const stage = useRef<HTMLDivElement>(null);
  const history = useRef<Box[][]>([]);
  const drag = useRef<{ i: number; mode: "move" | "size"; x: number; y: number; b: Box } | null>(null);

  const style = p.styles.find((s) => s.id === styleId);
  const photos = p.photos;
  const photo = (b: Box) => b.src === "upload" ? upload : b.src || (photos.length ? photos[(b.n ?? 0) % photos.length] : undefined);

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

  const commit = (next: Box[], remember = true) => {
    if (remember) history.current = [...history.current.slice(-49), boxes];
    setBoxes(next);
    setDirty(true);
  };
  const change = (patch: Partial<Box>, remember = true) => sel !== null && commit(boxes.map((b, i) => (i === sel ? { ...b, ...patch } : b)), remember);
  const undo = () => {
    const prev = history.current.pop();
    if (prev) { setBoxes(prev); setSel(null); }
  };

  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement;
      if (!p.editable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName)) return;
      if ((e.metaKey || e.ctrlKey) && e.key === "z") { e.preventDefault(); undo(); return; }
      if (sel === null) return;
      const step = e.shiftKey ? 10 : 1;
      const d = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] }[e.key];
      if (d) { e.preventDefault(); change({ x: boxes[sel].x + d[0], y: boxes[sel].y + d[1] }); }
      if (e.key === "Delete" || e.key === "Backspace") { e.preventDefault(); commit(boxes.filter((_, i) => i !== sel)); setSel(null); }
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  });

  const down = (e: React.PointerEvent, i: number, mode: "move" | "size") => {
    e.stopPropagation();
    setSel(i);
    if (!p.editable) return;
    history.current = [...history.current.slice(-49), boxes];
    drag.current = { i, mode, x: e.clientX, y: e.clientY, b: boxes[i] };
    (e.currentTarget as Element).setPointerCapture(e.pointerId);
  };
  const move = (e: React.PointerEvent) => {
    const d = drag.current;
    if (!d) return;
    const dx = (e.clientX - d.x) / k, dy = (e.clientY - d.y) / k;
    let patch: Partial<Box>;
    if (d.mode === "move") {
      let x = d.b.x + dx, y = d.b.y + dy;
      const v = Math.abs(x + d.b.w / 2 - W / 2) < 12, h = Math.abs(y + d.b.h / 2 - H / 2) < 12; // snap to the centre lines
      if (v) x = W / 2 - d.b.w / 2;
      if (h) y = H / 2 - d.b.h / 2;
      setGuide({ v, h });
      patch = { x: Math.round(x), y: Math.round(y) };
    } else patch = { w: Math.max(20, Math.round(d.b.w + dx)), h: Math.max(20, Math.round(d.b.h + dy)) };
    setBoxes((all) => all.map((b, j) => (j === d.i ? { ...b, ...patch } : b)));
    setDirty(true);
  };
  const up = () => { drag.current = null; setGuide({ v: false, h: false }); };

  const pickStyle = (id: string) => {
    if (dirty && !confirm("Switch style? Your changes to this layout are replaced by the new style.")) return;
    const s = p.styles.find((x) => x.id === id);
    history.current = [...history.current, boxes];
    setStyleId(id);
    setBoxes(s?.boxes.length ? s.boxes : FALLBACK);
    setSel(null);
    setDirty(true);
  };
  const add = (b: Box) => { commit([...boxes, b]); setSel(boxes.length); };
  const order = (dir: -1 | 1) => {
    if (sel === null || sel + dir < 0 || sel + dir >= boxes.length) return;
    const next = [...boxes];
    [next[sel], next[sel + dir]] = [next[sel + dir], next[sel]];
    commit(next);
    setSel(sel + dir);
  };

  const b = sel !== null ? boxes[sel] : undefined;
  const isText = b && b.kind !== "image" && b.kind !== "panel";
  const shadow = !b?.shadow ? "none" : OFFSET.test(b.shadow) ? "offset" : "soft";
  const swatch = (value: string | undefined, set: (c: string) => void) => (
    <div className="swatches">
      <input type="color" value={hex(value)} onChange={(e) => set(e.target.value)} aria-label="Pick any colour" />
      {SWATCHES.map((c) => <button key={c} type="button" style={{ background: c }} aria-label={c} aria-pressed={hex(value) === c} onClick={() => set(c)} />)}
    </div>
  );

  return (
    <section className="card builder">
      <div className="canvas-wrap">
        <div ref={stage} className="stage" style={{ height: H * k }} onPointerDown={() => setSel(null)}>
          <div style={{ width: W, height: H, transform: `scale(${k})`, transformOrigin: "0 0", position: "absolute", left: 0, top: 0 }}>
            <PinLayout boxes={boxes} photo={photo} background={style?.background_url ?? undefined}
              text={(x) => (x.kind === "headline" ? text.headline : x.kind === "subline" ? text.subline : p.host)} />
            {boxes.map((x, i) => (
              <div key={i} className={`hit${sel === i ? " on" : ""}`} title={label(boxes, i)}
                style={{ left: x.x, top: x.y, width: x.w, height: x.h, outlineWidth: 2 / k, outlineOffset: 1 / k }}
                onPointerDown={(e) => down(e, i, "move")} onPointerMove={move} onPointerUp={up}>
                {sel === i && p.editable ? (
                  <span className="grip" style={{ width: 22 / k, height: 22 / k, right: -11 / k, bottom: -11 / k, borderWidth: 2 / k }}
                    onPointerDown={(e) => down(e, i, "size")} onPointerMove={move} onPointerUp={up} />
                ) : null}
              </div>
            ))}
            {guide.v ? <div className="guide" style={{ left: W / 2, top: 0, width: 2 / k, height: H }} /> : null}
            {guide.h ? <div className="guide" style={{ top: H / 2, left: 0, height: 2 / k, width: W }} /> : null}
          </div>
        </div>
        <p className="small muted" style={{ textAlign: "center" }}>Drag to move, pull the corner to resize. Arrow keys nudge, ⌘/Ctrl+Z undoes.</p>
      </div>

      <fieldset className="inspector" disabled={!p.editable}>
        <input type="hidden" form={p.formId} name="template_id" value={styleId} />
        {dirty ? <input type="hidden" form={p.formId} name="boxes" value={JSON.stringify(boxes)} /> : null}
        {/* Outside the photo picker so the chosen file stays in the form when another layer is selected */}
        <input type="file" id={`${p.formId}-photo`} form={p.formId} name="photo" accept=".png,.jpg,.jpeg,.webp" hidden aria-label="Upload your own photo"
          onChange={(e) => { const f = e.target.files?.[0]; if (f) { setUpload(URL.createObjectURL(f)); change({ src: "upload" }); } }} />

        <div className="row" style={{ justifyContent: "space-between" }}>
          <label className="field" style={{ flex: 1 }}>Style
            <select value={styleId} onChange={(e) => pickStyle(e.target.value)}>
              <option value="">Plain</option>
              {p.styles.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
            </select>
          </label>
          <button type="button" className="btn sm" onClick={undo} disabled={!history.current.length} style={{ alignSelf: "end" }}>Undo</button>
          <button type="submit" form={p.formId} className="btn sm dark" style={{ alignSelf: "end" }}>{dirty ? "Save pin" : "Saved"}</button>
        </div>

        <label className="field"><span>Headline <span className="hint">aim for 40 characters</span></span>
          <input form={p.formId} name="headline" maxLength={80} value={text.headline} onChange={(e) => { setText({ ...text, headline: e.target.value }); setDirty(true); }} />
        </label>
        <label className="field">Subline
          <input form={p.formId} name="subline" maxLength={100} value={text.subline} onChange={(e) => { setText({ ...text, subline: e.target.value }); setDirty(true); }} />
        </label>

        <div>
          <span className="label">Layers</span>
          <div className="layers">
            {boxes.map((_, i) => <button key={i} type="button" className="chip" aria-pressed={sel === i} onClick={() => setSel(i)}>{label(boxes, i)}</button>)}
            <button type="button" className="chip line" onClick={() => add({ kind: "panel", x: 250, y: 600, w: 500, h: 300, fill: "#ffffff", radius: 40 })}><Icon name="plus" size={14} />Shape</button>
            <button type="button" className="chip line" onClick={() => add({ kind: "image", x: 250, y: 500, w: 500, h: 500, n: 0, radius: 24 })}><Icon name="plus" size={14} />Photo</button>
          </div>
        </div>

        {b && sel !== null ? (
          <div className="props">
            <div className="row" style={{ justifyContent: "space-between" }}>
              <strong>{label(boxes, sel)}</strong>
              <span className="row" style={{ gap: 6 }}>
                <button type="button" className="btn sm" onClick={() => order(1)} title="Bring forward">Forward</button>
                <button type="button" className="btn sm" onClick={() => order(-1)} title="Send backward">Back</button>
                <button type="button" className="btn sm" onClick={() => add({ ...b, x: b.x + 30, y: b.y + 30 })}>Duplicate</button>
                <button type="button" className="btn sm danger" onClick={() => { commit(boxes.filter((_, i) => i !== sel)); setSel(null); }}>Delete</button>
              </span>
            </div>

            {isText ? (
              <>
                <div className="grid2">
                  <label className="field">Font
                    <select value={b.font ?? "sans"} onChange={(e) => change({ font: e.target.value as Box["font"] })}>
                      {(Object.keys(FONTS) as (keyof typeof FONTS)[]).map((f) => <option key={f} value={f}>{FONT_NAMES[f]}</option>)}
                    </select>
                  </label>
                  <label className="field"><span>Size <span className="hint">{b.size ?? 64}px, shrinks to fit</span></span>
                    <input type="range" min={16} max={240} step={2} value={b.size ?? 64} onChange={(e) => change({ size: +e.target.value }, false)} onPointerDown={() => change({}, true)} />
                  </label>
                </div>
                <div className="field"><span>Colour</span>{swatch(b.color, (c) => change({ color: c }))}</div>
                <div className="row" style={{ gap: 6, flexWrap: "wrap" }}>
                  {(["left", "center", "right"] as const).map((a) => <button key={a} type="button" className="chip" aria-pressed={(b.align ?? "left") === a} onClick={() => change({ align: a })}>{a[0].toUpperCase() + a.slice(1)}</button>)}
                  <button type="button" className="chip" aria-pressed={!!b.upper} onClick={() => change({ upper: !b.upper })}>CAPITALS</button>
                  {(b.font ?? "sans") === "sans" ? <button type="button" className="chip" aria-pressed={b.weight === 700} onClick={() => change({ weight: b.weight === 700 ? 400 : 700 })}><strong>Bold</strong></button> : null}
                </div>
                <label className="field"><span>Letter spacing <span className="hint">{Math.round((b.spacing ?? 0) * 100)}</span></span>
                  <input type="range" min={-5} max={30} value={Math.round((b.spacing ?? 0) * 100)} onChange={(e) => change({ spacing: +e.target.value / 100 }, false)} onPointerDown={() => change({}, true)} />
                </label>
              </>
            ) : null}

            {b.kind === "panel" ? (
              <>
                <div className="field"><span>Colour</span>{swatch(b.fill, (c) => change({ fill: withAlpha(c, alpha(b.fill)) }))}</div>
                <div className="grid2">
                  <label className="field"><span>Transparency <span className="hint">{Math.round((1 - alpha(b.fill)) * 100)}%</span></span>
                    <input type="range" min={0} max={90} value={Math.round((1 - alpha(b.fill)) * 100)} onChange={(e) => change({ fill: withAlpha(hex(b.fill), 1 - +e.target.value / 100) }, false)} onPointerDown={() => change({}, true)} />
                  </label>
                  <label className="field"><span>Corners <span className="hint">{b.radius ?? 0}</span></span>
                    <input type="range" min={0} max={300} value={b.radius ?? 0} onChange={(e) => change({ radius: +e.target.value }, false)} onPointerDown={() => change({}, true)} />
                  </label>
                </div>
                <div className="grid2">
                  <label className="field">Shadow
                    <select value={shadow} onChange={(e) => change({ shadow: e.target.value === "none" ? undefined : e.target.value === "offset" ? "16px 16px 0 #1f4d4a" : "0 16px 40px rgba(0,0,0,0.28)" })}>
                      <option value="none">None</option><option value="offset">Offset block</option><option value="soft">Soft</option>
                    </select>
                  </label>
                  {shadow === "offset" ? <div className="field"><span>Shadow colour</span>{swatch(b.shadow!.trim().split(/\s+/).pop(), (c) => change({ shadow: `16px 16px 0 ${c}` }))}</div> : null}
                </div>
              </>
            ) : null}

            {b.kind === "image" ? (
              <>
                <div className="picker">
                  {photos.map((u, i) => (
                    <label key={u}>
                      <input type="radio" name="builder-photo" checked={photo(b) === u} onChange={() => change({ src: u })} aria-label={`Photo ${i + 1} from the article`} />
                      <img src={u} alt="" loading="lazy" />
                      <span className="tick"><Icon name="check" size={14} /></span>
                    </label>
                  ))}
                  <label className="up" htmlFor={`${p.formId}-photo`}>
                    {upload ? <img src={upload} alt="" style={{ position: "absolute", inset: 0, width: "100%", height: "100%", objectFit: "cover", borderRadius: 12 }} /> : <Icon name="upload" size={22} />}
                    <span>Upload</span>
                  </label>
                </div>
                <label className="field"><span>Corners <span className="hint">{b.radius ?? 0}</span></span>
                  <input type="range" min={0} max={300} value={b.radius ?? 0} onChange={(e) => change({ radius: +e.target.value }, false)} onPointerDown={() => change({}, true)} />
                </label>
              </>
            ) : null}
          </div>
        ) : <p className="small muted">Click anything on the pin, or a layer above, to change it.</p>}
      </fieldset>
    </section>
  );
}
