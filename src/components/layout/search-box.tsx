"use client";
import { Search } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useId, useRef, useState, type KeyboardEvent } from "react";
import { api } from "@/lib/api-client";
import { cn } from "@/lib/format";

type Hit = { title: string; slug: string };

/** Search with suggestions, following the ARIA combobox pattern. Works as a plain form without JavaScript. */
export function SearchBox({ defaultValue = "", large, cities }: { defaultValue?: string; large?: boolean; cities?: string[] }) {
  const router = useRouter();
  const id = useId();
  const [q, setQ] = useState(defaultValue);
  const [hits, setHits] = useState<Hit[]>([]);
  const [open, setOpen] = useState(false);
  const [at, setAt] = useState(-1);
  const typed = useRef(false);
  useEffect(() => {
    if (!typed.current || q.trim().length < 2) return;
    const abort = new AbortController();
    const t = setTimeout(() => api<Hit[]>("GET", `/search/suggest?q=${encodeURIComponent(q)}`, { signal: abort.signal }).then((h) => { setHits(h); setOpen(true); setAt(-1); }).catch(() => {}), 180);
    return () => { clearTimeout(t); abort.abort(); };
  }, [q]);
  const shown = open && q.trim().length >= 2 && hits.length > 0;
  const keys = (e: KeyboardEvent) => {
    if (e.key === "Escape") setOpen(false);
    if (!shown) return;
    if (e.key === "ArrowDown") { e.preventDefault(); setAt((a) => (a + 1) % hits.length); }
    if (e.key === "ArrowUp") { e.preventDefault(); setAt((a) => (a <= 0 ? hits.length : a) - 1); }
    if (e.key === "Enter" && at >= 0) { e.preventDefault(); setOpen(false); router.push(`/l/${hits[at]!.slug}`); }
  };
  return (
    <form action="/search" role="search" className={cn("relative flex w-full rounded-xl bg-surface text-ink", large ? "flex-wrap p-1.5 sm:flex-nowrap" : "border border-muted/50")}
      onBlur={(e) => { if (!e.currentTarget.contains(e.relatedTarget)) setOpen(false); }}>
      <label htmlFor={`${id}-q`} className="sr-only">Search listings</label>
      <input id={`${id}-q`} name="q" type="search" value={q} maxLength={120} autoComplete="off" placeholder="Phones, sofas, scooters" role="combobox" aria-expanded={shown} aria-controls={`${id}-l`} aria-autocomplete="list"
        aria-activedescendant={at >= 0 ? `${id}-${at}` : undefined} onChange={(e) => { typed.current = true; setQ(e.target.value); }} onKeyDown={keys} onFocus={() => setOpen(true)}
        className={cn("min-w-0 flex-1 rounded-xl bg-transparent px-4 placeholder:text-muted", large ? "min-h-13 basis-full text-lg sm:basis-0" : "min-h-11")} />
      {cities && (
        <select name="city" aria-label="City" defaultValue="" className="min-h-13 min-w-0 flex-1 rounded-xl bg-transparent px-3 sm:max-w-44 sm:border-l sm:border-line sm:rounded-none">
          <option value="">All of India</option>
          {cities.map((c) => <option key={c}>{c}</option>)}
        </select>
      )}
      <button className={cn("inline-flex items-center justify-center gap-2 font-semibold", large ? "min-h-13 rounded-lg bg-marigold px-6 text-lg text-on-marigold" : "w-12 rounded-r-xl text-muted hover:text-ink")} aria-label="Search">
        <Search aria-hidden className="size-5" />{large && "Search"}
      </button>
      {shown && (
        <ul id={`${id}-l`} role="listbox" aria-label="Suggestions" className="absolute inset-x-0 top-full z-40 mt-2 overflow-hidden rounded-xl border border-line bg-surface py-1.5 shadow-xl">
          {hits.map((h, i) => (
            <li key={h.slug} id={`${id}-${i}`} role="option" aria-selected={i === at} onMouseEnter={() => setAt(i)} onMouseDown={(e) => { e.preventDefault(); setOpen(false); router.push(`/l/${h.slug}`); }} className={cn("cursor-pointer truncate px-4 py-2.5", i === at && "bg-sunken")}>{h.title}</li>
          ))}
        </ul>
      )}
    </form>
  );
}
