import Link from "next/link";
import type { ReactNode } from "react";
import { cn, humanize } from "@/lib/format";
import { formatMoney } from "@/lib/money";

export function PriceTag({ minor, currency, className }: { minor: number; currency?: string; className?: string }) {
  return <span className={cn("price-tag", className)}>{formatMoney(minor, currency)}</span>;
}

type Tone = "good" | "warn" | "danger" | "info" | "plain";
const tones: Record<Tone, string> = { good: "bg-good-soft text-good", warn: "bg-warn-soft text-warn", danger: "bg-danger-soft text-danger", info: "bg-info-soft text-info", plain: "bg-sunken text-muted" };
const STATUS_TONE: Record<string, Tone> = {
  ACTIVE: "good", COMPLETED: "good", PAID: "good", CAPTURED: "good", PROCESSED: "good", ACCEPTED: "good", RESOLVED: "good", PUBLISHED: "good",
  PENDING_REVIEW: "warn", PENDING: "warn", AWAITING_PAYMENT: "warn", REQUESTED: "warn", OPEN: "warn", UNPAID: "warn", PARTIALLY_REFUNDED: "warn", RESERVED: "warn",
  REJECTED: "danger", REMOVED: "danger", FAILED: "danger", SUSPENDED: "danger", MISMATCH: "danger", DECLINED: "danger", CONFIRMED: "info", DISPATCHED: "info", IN_REVIEW: "info",
};
const STATUS_LABEL: Record<string, string> = {
  PENDING_REVIEW: "In review", AWAITING_PAYMENT: "Waiting for payment", CONFIRMED: "To hand over", DISPATCHED: "On its way", PARTIALLY_REFUNDED: "Partly refunded", MISMATCH: "Amount mismatch", ACTIVE: "Active",
};
export const statusLabel = (status: string) => STATUS_LABEL[status] ?? humanize(status);

export function Badge({ children, tone = "plain" }: { children: ReactNode; tone?: Tone }) {
  return <span className={cn("inline-flex items-center rounded px-2 py-0.5 text-[0.9rem] font-medium whitespace-nowrap", tones[tone])}>{children}</span>;
}
export const Status = ({ value }: { value: string }) => <Badge tone={STATUS_TONE[value] ?? "plain"}>{statusLabel(value)}</Badge>;

export function PageHeader({ title, children, intro }: { title: string; intro?: ReactNode; children?: ReactNode }) {
  return (
    <div className="mb-7 flex flex-wrap items-end justify-between gap-x-6 gap-y-4">
      <div><h1 className="text-3xl">{title}</h1>{intro && <p className="mt-2 max-w-[62ch] text-muted">{intro}</p>}</div>
      {children && <div className="flex flex-wrap gap-3">{children}</div>}
    </div>
  );
}

export function Panel({ title, action, children, className }: { title?: string; action?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section className={cn("rounded-xl border border-line bg-surface p-5", className)}>
      {(title || action) && <div className="mb-4 flex flex-wrap items-center justify-between gap-3">{title && <h2 className="text-lg">{title}</h2>}{action}</div>}
      {children}
    </section>
  );
}

export function Empty({ title, children, action }: { title: string; children?: ReactNode; action?: ReactNode }) {
  return (
    <div className="rounded-xl border border-dashed border-muted/50 px-6 py-12 text-center">
      <p className="text-lg font-semibold">{title}</p>
      {children && <p className="mx-auto mt-1 max-w-[46ch] text-muted">{children}</p>}
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}

export const Notice = ({ children, tone = "info", className }: { children: ReactNode; tone?: Tone; className?: string }) => <div className={cn("rounded-lg px-4 py-3", tones[tone], className)}>{children}</div>;

export function Facts({ items, className }: { items: [string, ReactNode][]; className?: string }) {
  return (
    <dl className={cn("grid gap-x-6 gap-y-3 sm:grid-cols-2", className)}>
      {items.filter(([, v]) => v !== null && v !== undefined && v !== "").map(([k, v]) => <div key={k} className="min-w-0"><dt className="text-[0.95rem] text-muted">{k}</dt><dd className="break-words font-medium">{v}</dd></div>)}
    </dl>
  );
}

const query = (params: Record<string, string | undefined>) => {
  const q = new URLSearchParams(Object.entries(params).filter((e): e is [string, string] => Boolean(e[1]))).toString();
  return q ? `?${q}` : "";
};

/** Filters that live in the URL, so they survive reloads and can be shared. */
export function FilterTabs({ base, param = "status", current, options, params = {} }: { base: string; param?: string; current?: string; params?: Record<string, string | undefined>; options: { value: string; label: string; count?: number }[] }) {
  return (
    <nav aria-label="Filter" className="-mx-1 mb-6 flex gap-1 overflow-x-auto px-1 py-1">
      {options.map((o) => {
        const active = (current ?? "") === o.value;
        return (
          <Link key={o.value} href={base + query({ ...params, [param]: o.value })} aria-current={active ? "page" : undefined}
            className={cn("flex min-h-10 items-center gap-2 rounded-lg px-3.5 font-medium whitespace-nowrap", active ? "bg-leaf text-on-leaf" : "text-muted hover:bg-sunken hover:text-ink")}>
            {o.label}{o.count !== undefined && <span className="tabular opacity-80">{o.count}</span>}
          </Link>
        );
      })}
    </nav>
  );
}

export function Pagination({ page, pages, base, params = {} }: { page: number; pages: number; base: string; params?: Record<string, string | undefined> }) {
  if (pages <= 1) return null;
  const link = "inline-flex min-h-11 items-center rounded-lg border border-line bg-surface px-4 font-medium hover:bg-sunken";
  return (
    <nav aria-label="Pages" className="mt-9 flex items-center justify-center gap-4">
      {page > 1 && <Link className={link} href={base + query({ ...params, page: String(page - 1) })}>Previous</Link>}
      <span className="tabular text-muted">Page {page} of {pages}</span>
      {page < pages && <Link className={link} href={base + query({ ...params, page: String(page + 1) })}>Next</Link>}
    </nav>
  );
}

export function Table({ head, children, label }: { head: ReactNode[]; children: ReactNode; label: string }) {
  return (
    <div className="overflow-x-auto rounded-xl border border-line bg-surface" tabIndex={0} role="region" aria-label={label}>
      <table className="w-full min-w-[42rem] text-left [&_td]:px-4 [&_td]:py-3 [&_td]:align-top [&_th]:px-4 [&_th]:py-3 [&_tbody_tr]:border-t [&_tbody_tr]:border-line">
        <thead><tr className="text-[0.95rem] text-muted">{head.map((h, i) => <th key={i} scope="col" className="font-medium">{h}</th>)}</tr></thead>
        <tbody>{children}</tbody>
      </table>
    </div>
  );
}

export function Stars({ rating, count }: { rating: number | null; count?: number }) {
  if (rating === null) return <span className="text-muted">No reviews yet</span>;
  const width = `${(rating / 5) * 100}%`;
  return (
    <span className="inline-flex items-center gap-1.5" role="img" aria-label={`${rating.toFixed(1)} out of 5${count !== undefined ? ` from ${count} reviews` : ""}`}>
      <span aria-hidden className="relative inline-block leading-none tracking-[0.08em]">
        <span className="text-muted/40">★★★★★</span>
        <span className="absolute inset-y-0 left-0 overflow-hidden text-[#c98500] dark:text-marigold" style={{ width }}>★★★★★</span>
      </span>
      <span aria-hidden className="tabular font-medium">{rating.toFixed(1)}</span>
      {count !== undefined && <span aria-hidden className="text-muted">({count})</span>}
    </span>
  );
}

export const Skeleton = ({ className }: { className?: string }) => <div aria-hidden className={cn("skeleton", className)} />;
export const Avatar = ({ name, className }: { name: string; className?: string }) => (
  <span aria-hidden className={cn("grid size-10 shrink-0 place-items-center rounded-full bg-leaf font-semibold text-on-leaf", className)}>{name.trim()[0]?.toUpperCase()}</span>
);
