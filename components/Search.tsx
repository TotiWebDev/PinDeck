"use client";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { search, type Hit } from "@/app/actions.ts";
import { Icon } from "@/components/Icon.tsx";

const PAGES: Hit[] = [
  ["Today", "/"], ["Posts and pins", "/posts"], ["Pins to review", "/posts?filter=review"], ["Review pins one by one", "/review"], ["Fill the calendar", "/calendar/fill"], ["Create pins", "/create"], ["Calendar", "/calendar"],
  ["Calendar, week view", "/calendar?view=week"], ["History", "/history"], ["Failed pins", "/history?f=failed"], ["Boards", "/boards"], ["Templates", "/templates"], ["Settings", "/settings"],
].map(([label, href]) => ({ kind: "Page" as const, label, sub: "Go to", href }));

/** Top-bar search: pages, articles, pins and boards as you type. Ctrl/⌘ K or / focuses it; arrows and Enter pick; Enter alone searches Posts. */
export function Search() {
  const router = useRouter();
  const input = useRef<HTMLInputElement>(null);
  const [q, setQ] = useState("");
  const [hits, setHits] = useState<Hit[]>([]);
  const [at, setAt] = useState(-1);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      const typing = e.target instanceof HTMLElement && e.target.closest("input, textarea, select, [contenteditable=true]");
      if ((e.key === "k" && (e.metaKey || e.ctrlKey)) || (e.key === "/" && !typing)) { e.preventDefault(); input.current?.focus(); input.current?.select(); }
    };
    addEventListener("keydown", key);
    return () => removeEventListener("keydown", key);
  }, []);

  useEffect(() => {
    const words = q.trim().toLowerCase();
    const pages = words ? PAGES.filter((p) => p.label.toLowerCase().includes(words)) : [];
    setHits(pages);
    setAt(-1);
    if (words.length < 2) return;
    let live = true;
    const t = setTimeout(() => search(words).then((r) => { if (live) setHits([...pages, ...r]); }).catch(() => {}), 150);
    return () => { live = false; clearTimeout(t); }; // a slower, older answer never replaces a newer one
  }, [q]);

  const go = (href: string) => { setOpen(false); setQ(""); input.current?.blur(); router.push(href); };
  const shown = open && q.trim() ? hits : [];

  return (
    <form className="search" role="search" onSubmit={(e) => { e.preventDefault(); go(at >= 0 && hits[at] ? hits[at].href : `/posts?q=${encodeURIComponent(q.trim())}`); }}>
      <Icon name="search" />
      <input ref={input} name="q" type="search" value={q} placeholder="Search posts, pins and boards" autoComplete="off"
        role="combobox" aria-label="Search posts, pins and boards" aria-expanded={shown.length > 0} aria-controls="search-results" aria-autocomplete="list"
        aria-activedescendant={at >= 0 && shown[at] ? `hit-${at}` : undefined}
        onChange={(e) => { setQ(e.target.value); setOpen(true); }} onFocus={() => setOpen(true)} onBlur={() => setTimeout(() => setOpen(false), 120)}
        onKeyDown={(e) => {
          if (e.key === "ArrowDown") { e.preventDefault(); setAt((i) => Math.min(shown.length - 1, i + 1)); }
          if (e.key === "ArrowUp") { e.preventDefault(); setAt((i) => Math.max(-1, i - 1)); }
          if (e.key === "Escape") { setOpen(false); input.current?.blur(); }
        }} />
      <kbd className="search-key hide-s" aria-hidden>⌘K</kbd>
      {shown.length ? (
        <ul id="search-results" role="listbox" className="search-results">
          {shown.map((h, i) => (
            <li key={h.kind + h.href} id={`hit-${i}`} role="option" aria-selected={i === at} onMouseDown={(e) => { e.preventDefault(); go(h.href); }} onMouseEnter={() => setAt(i)}>
              {h.img ? <img className="thumb" src={h.img} alt="" /> : <span className="search-kind">{h.kind[0]}</span>}
              <span className="grow"><span className="search-label">{h.label}</span><span className="small muted">{h.kind} · {h.sub}</span></span>
            </li>
          ))}
        </ul>
      ) : null}
    </form>
  );
}
