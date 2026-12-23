"use client";
import { SlidersHorizontal } from "lucide-react";
import { useRouter } from "next/navigation";
import { useRef, useState, useTransition, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { CONDITION_LABELS } from "@/config/labels";
import { cn } from "@/lib/format";
import type { CategoryAttribute } from "@/modules/categories/schemas";

type Props = {
  params: Record<string, string>;
  categories: { slug: string; name: string; children: { slug: string; name: string }[] }[];
  attributes: CategoryAttribute[];
  cities: string[];
  total: number;
};
const label = "mb-1 block font-medium";

/** All filters live in the URL. On phones they open in a sheet; on wide screens they sit beside the results. */
export function Filters(props: Props) {
  const [open, setOpen] = useState(false);
  const count = Object.keys(props.params).filter((k) => !["q", "sort", "page"].includes(k)).length;
  return (
    <>
      <Button variant="secondary" className="lg:hidden" onClick={() => setOpen(true)}><SlidersHorizontal aria-hidden className="size-4" />Filters{count ? ` (${count})` : ""}</Button>
      <Dialog open={open} onClose={() => setOpen(false)} title="Filters"><FilterForm {...props} onDone={() => setOpen(false)} /></Dialog>
    </>
  );
}

export function FilterForm({ params, categories, attributes, cities, onDone }: Props & { onDone?: () => void }) {
  const router = useRouter();
  const form = useRef<HTMLFormElement>(null);
  const [pending, start] = useTransition();
  function apply(event?: FormEvent) {
    event?.preventDefault();
    const next = new URLSearchParams();
    for (const [k, v] of new FormData(form.current!)) {
      if (!v) continue;
      const old = next.get(k);
      next.set(k, old ? `${old},${v}` : String(v));
    }
    // Attribute filters belong to one category.
    if (next.get("category") !== (params.category ?? null)) for (const k of [...next.keys()]) if (k.startsWith("a.")) next.delete(k);
    if (!next.get("city")) next.delete("radius");
    start(() => router.push(`/search?${next}`));
    onDone?.();
  }
  const live = onDone ? undefined : () => apply();
  const checked = (key: string, value: string) => (params[key] ?? "").split(",").includes(value);
  return (
    <form ref={form} onSubmit={apply} key={JSON.stringify(params)} aria-label="Filters" aria-busy={pending} className={cn("grid gap-6 transition-opacity", pending && "opacity-60")}>
      <input type="hidden" name="q" value={params.q ?? ""} /><input type="hidden" name="sort" value={params.sort ?? ""} />
      <label><span className={label}>Category</span>
        <select name="category" defaultValue={params.category ?? ""} onChange={live} className="control">
          <option value="">All categories</option>
          {categories.map((c) => <optgroup key={c.slug} label={c.name}><option value={c.slug}>All {c.name.toLowerCase()}</option>{c.children.map((s) => <option key={s.slug} value={s.slug}>{s.name}</option>)}</optgroup>)}
        </select>
      </label>
      <Range legend="Price in rupees" name="" keys={["min", "max"]} params={params} />
      <div className="grid gap-3">
        <label><span className={label}>City</span><select name="city" defaultValue={params.city ?? ""} onChange={live} className="control"><option value="">All of India</option>{cities.map((c) => <option key={c}>{c}</option>)}</select></label>
        {params.city && <label><span className={label}>Distance</span><select name="radius" defaultValue={params.radius ?? ""} onChange={live} className="control"><option value="">In this city</option>{[25, 50, 100, 200].map((r) => <option key={r} value={r}>Cities within {r} km</option>)}</select></label>}
      </div>
      <fieldset><legend className={label}>Condition</legend>{Object.entries(CONDITION_LABELS).map(([v, t]) => <Tick key={v} name="condition" value={v} text={t} on={checked("condition", v)} change={live} />)}</fieldset>
      {attributes.filter((a) => a.filterable).map((a) => a.type === "number"
        ? <Range key={a.key} legend={a.unit ? `${a.label} (${a.unit})` : a.label} name={`a.${a.key}.`} keys={["min", "max"]} params={params} />
        : <fieldset key={a.key}><legend className={label}>{a.label}</legend><div className="max-h-52 overflow-y-auto">{a.options.map((o) => <Tick key={o} name={`a.${a.key}`} value={o} text={o} on={checked(`a.${a.key}`, o)} change={live} />)}</div></fieldset>)}
      <label><span className={label}>Listed</span><select name="within" defaultValue={params.within ?? ""} onChange={live} className="control"><option value="">Any time</option><option value="1">Last 24 hours</option><option value="7">Last 7 days</option><option value="30">Last 30 days</option></select></label>
      <fieldset><legend className="sr-only">More</legend><Tick name="online" value="true" text="Online payment accepted" on={params.online === "true"} change={live} /><Tick name="negotiable" value="true" text="Open to offers" on={params.negotiable === "true"} change={live} /></fieldset>
      <div className="flex flex-wrap gap-3"><Button type="submit" busy={pending}>Show results</Button><Button variant="quiet" onClick={() => { start(() => router.push(params.q ? `/search?q=${encodeURIComponent(params.q)}` : "/search")); onDone?.(); }}>Clear filters</Button></div>
    </form>
  );
}
const Tick = ({ name, value, text, on, change }: { name: string; value: string; text: string; on: boolean; change?: () => void }) => (
  <label className="flex min-h-9 items-center gap-3"><input type="checkbox" name={name} value={value} defaultChecked={on} onChange={change} className="size-5 accent-[var(--leaf)]" />{text}</label>
);
const Range = ({ legend, name, keys, params }: { legend: string; name: string; keys: [string, string]; params: Record<string, string> }) => (
  <fieldset><legend className={label}>{legend}</legend><div className="flex items-center gap-2">{keys.map((k, i) => <input key={k} type="number" min={0} inputMode="numeric" name={name + k} defaultValue={params[name + k] ?? ""} aria-label={`${legend}: ${i ? "highest" : "lowest"}`} placeholder={i ? "Highest" : "Lowest"} className="control min-w-0" />)}</div></fieldset>
);

export function SortSelect({ params }: { params: Record<string, string> }) {
  const router = useRouter();
  return (
    <label className="flex items-center gap-2"><span className="text-muted max-sm:sr-only">Sort by</span>
      <select className="control w-auto" defaultValue={params.sort ?? "relevance"} onChange={(e) => { const next = new URLSearchParams(params); next.set("sort", e.target.value); next.delete("page"); router.push(`/search?${next}`); }}>
        <option value="relevance">{params.q ? "Best match" : "Recommended"}</option><option value="newest">Newest</option><option value="price-asc">Price, low to high</option><option value="price-desc">Price, high to low</option>
      </select>
    </label>
  );
}
