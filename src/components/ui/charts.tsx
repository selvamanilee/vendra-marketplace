"use client";
import { animate, motion, useReducedMotion } from "motion/react";
import Link from "next/link";
import { useEffect, useId, useRef, useState, type PointerEvent } from "react";
import { cn, formatNumber } from "@/lib/format";
import { formatMoney, formatMoneyCompact } from "@/lib/money";

type Kind = "number" | "money";
const full = (v: number, k: Kind) => (k === "money" ? formatMoney(v) : formatNumber(v));
const short = (v: number, k: Kind) => (k === "money" ? formatMoneyCompact(v) : formatNumber(v));
const day = (iso: string) => new Date(`${iso}T00:00:00Z`).toLocaleDateString("en-IN", { day: "numeric", month: "short", timeZone: "UTC" });

/** Counts up once when it first appears. The final value is in the markup from the start. */
export function StatTile({ label, value, kind = "number", change, note, href }: { label: string; value: number; kind?: Kind; change?: number | null; note?: string; href?: string }) {
  const ref = useRef<HTMLSpanElement>(null);
  const still = useReducedMotion();
  useEffect(() => {
    if (still || !value) return;
    const c = animate(0, value, { duration: 0.7, ease: "easeOut", onUpdate: (v) => { if (ref.current) ref.current.textContent = full(kind === "money" ? Math.round(v / 100) * 100 : Math.round(v), kind); }, onComplete: () => { if (ref.current) ref.current.textContent = full(value, kind); } });
    return () => c.stop();
  }, [value, kind, still]);
  const body = (
    <>
      <span className="text-muted">{label}</span>
      <span ref={ref} className="tabular text-3xl font-bold [font-stretch:92%]">{full(value, kind)}</span>
      {(change !== undefined && change !== null) ? <span className={cn("text-[0.95rem]", change >= 0 ? "text-good" : "text-danger")}>{change >= 0 ? "Up" : "Down"} {Math.abs(change)}% on the period before</span> : note && <span className="text-[0.95rem] text-muted">{note}</span>}
    </>
  );
  const cls = "flex min-w-0 flex-col gap-1 rounded-xl border border-line bg-surface p-5";
  return href ? <Link href={href} className={cn(cls, "transition-colors hover:border-leaf")}>{body}</Link> : <div className={cls}>{body}</div>;
}

/** One measure over time. Hover, touch or arrow keys read out a day; the table holds every value. */
export function TimeChart({ data, title, kind = "number" }: { data: { day: string; value: number }[]; title: string; kind?: Kind }) {
  const [at, setAt] = useState<number | null>(null);
  const id = useId();
  // Drawn at the real width, so that labels keep their size on phones.
  const [W, setW] = useState(560);
  const box = useRef<HTMLElement>(null);
  useEffect(() => {
    const watch = new ResizeObserver(([e]) => { if (e && e.contentRect.width > 0) setW(Math.round(e.contentRect.width)); });
    if (box.current) watch.observe(box.current);
    return () => watch.disconnect();
  }, []);
  const [H, L, R, T, B] = [210, 52, 8, 12, 26];
  const max = Math.max(...data.map((d) => d.value));
  const top = niceMax(max || 1, kind);
  const x = (i: number) => L + (i / Math.max(1, data.length - 1)) * (W - L - R);
  const y = (v: number) => T + (1 - v / top) * (H - T - B);
  const line = data.map((d, i) => `${i ? "L" : "M"}${x(i).toFixed(1)},${y(d.value).toFixed(1)}`).join("");
  const move = (e: PointerEvent<SVGSVGElement>) => {
    const area = e.currentTarget.getBoundingClientRect();
    const px = ((e.clientX - area.left) / area.width) * W;
    setAt(Math.max(0, Math.min(data.length - 1, Math.round(((px - L) / (W - L - R)) * (data.length - 1)))));
  };
  const total = data.reduce((s, d) => s + d.value, 0);
  const point = at === null ? null : data[at]!;
  return (
    <figure ref={box}>
      <figcaption className="mb-2 flex flex-wrap items-baseline justify-between gap-2">
        <span className="text-lg font-semibold">{title}</span>
        <span className="tabular text-muted" aria-live="polite">{point ? `${day(point.day)}: ${full(point.value, kind)}` : `${full(total, kind)} in ${data.length} days`}</span>
      </figcaption>
      {max === 0 ? <p className="grid h-40 place-items-center rounded-lg bg-sunken text-muted">Nothing in the last {data.length} days</p> : (
        <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-labelledby={id} tabIndex={0} className="w-full touch-pan-y" onPointerMove={move} onPointerLeave={() => setAt(null)} onBlur={() => setAt(null)}
          onKeyDown={(e) => { const d = e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0; if (d) { e.preventDefault(); setAt((c) => Math.max(0, Math.min(data.length - 1, (c ?? data.length - 1) + d))); } }}>
          <title id={id}>{`${title}: ${full(total, kind)} over ${data.length} days, highest ${full(max, kind)}`}</title>
          {[0, 0.5, 1].map((f) => <g key={f}><line x1={L} x2={W - R} y1={y(top * f)} y2={y(top * f)} stroke="var(--line)" /><text x={L - 8} y={y(top * f) + 4} textAnchor="end" fontSize="13" fill="var(--muted)">{short(top * f, kind)}</text></g>)}
          <motion.path d={`${line}L${x(data.length - 1)},${y(0)}L${x(0)},${y(0)}Z`} fill="var(--chart)" initial={{ opacity: 0 }} animate={{ opacity: 0.12 }} transition={{ duration: 0.5, delay: 0.3 }} />
          <motion.path d={line} fill="none" stroke="var(--chart)" strokeWidth="2" strokeLinejoin="round" initial={{ pathLength: 0 }} animate={{ pathLength: 1 }} transition={{ duration: 0.8, ease: "easeOut" }} />
          {[0, Math.floor(data.length / 2), data.length - 1].map((i, n) => <text key={i} x={x(i)} y={H - 6} textAnchor={n === 0 ? "start" : n === 2 ? "end" : "middle"} fontSize="13" fill="var(--muted)">{day(data[i]!.day)}</text>)}
          {point && at !== null && <g><line x1={x(at)} x2={x(at)} y1={T} y2={H - B} stroke="var(--muted)" strokeDasharray="3 3" /><circle cx={x(at)} cy={y(point.value)} r="5" fill="var(--chart)" stroke="var(--surface)" strokeWidth="2" /></g>}
        </svg>
      )}
      <details className="mt-2 text-[0.95rem]">
        <summary className="inline-block text-link">Show as a table</summary>
        <table className="mt-2 w-full tabular"><thead className="sr-only"><tr><th>Day</th><th>{title}</th></tr></thead><tbody>{data.filter((d) => d.value).map((d) => <tr key={d.day} className="border-t border-line"><td className="py-1">{day(d.day)}</td><td className="py-1 text-right">{full(d.value, kind)}</td></tr>)}</tbody></table>
      </details>
    </figure>
  );
}
function niceMax(v: number, kind: Kind) {
  const n = kind === "money" ? v / 100 : v;
  const p = 10 ** Math.floor(Math.log10(n));
  const nice = [1, 2, 4, 5, 10].find((m) => m * p >= n)! * p;
  return Math.max(kind === "money" ? nice * 100 : nice, 2);
}

export function BarList({ data, title }: { data: { name: string; value: number }[]; title: string }) {
  const max = Math.max(1, ...data.map((d) => d.value));
  return (
    <div>
      <h2 className="mb-3 text-lg">{title}</h2>
      <ul className="grid gap-3">
        {data.map((d) => (
          <li key={d.name} className="grid gap-1">
            <span className="flex justify-between gap-3"><span>{d.name}</span><span className="tabular text-muted">{formatNumber(d.value)}</span></span>
            <span aria-hidden className="h-2"><motion.span className="block h-full rounded-r bg-[var(--chart)]" initial={{ width: 0 }} animate={{ width: `${(d.value / max) * 100}%` }} transition={{ duration: 0.6, ease: "easeOut" }} /></span>
          </li>
        ))}
      </ul>
    </div>
  );
}
