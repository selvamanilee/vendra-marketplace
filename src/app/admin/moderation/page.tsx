import type { Metadata } from "next";
import Link from "next/link";
import { ModerationButtons } from "@/components/admin/forms";
import { SearchForm } from "@/components/admin/search-form";
import { Photo } from "@/components/listings/card";
import { Badge, Empty, FilterTabs, PageHeader, Pagination, Status, statusLabel } from "@/components/ui/display";
import { CONDITION_LABELS } from "@/config/labels";
import { ListingStatus } from "@/generated/prisma/enums";
import { formatDate, humanize, timeAgo } from "@/lib/format";
import { first, oneOf, type SearchParams } from "@/lib/load";
import { formatMoney } from "@/lib/money";
import { pageSchema } from "@/lib/pagination";
import { requirePage } from "@/lib/session";
import { listForModeration } from "@/modules/listings/service";
import { parseMarks } from "@/modules/media/domain";
export const metadata: Metadata = { title: "Listings" };
const flag = (f: string) => f.startsWith("keyword:") ? `Contains “${f.slice(8)}”` : f === "contact-details" ? "Contains contact details" : humanize(f);
export default async function Page({ searchParams }: { searchParams: SearchParams }) {
  const [actor, sp] = [await requirePage("/admin/moderation", "admin:moderate"), await first(searchParams)];
  // The queue opens by default; "all" lifts the filter.
  const status = sp.status === "ALL" || sp.q ? oneOf(sp.status, ListingStatus) : (oneOf(sp.status, ListingStatus) ?? "PENDING_REVIEW");
  const list = await listForModeration(actor, { ...pageSchema.parse({ ...sp, pageSize: 12 }), status, q: sp.q });
  return (
    <>
      <PageHeader title="Listings"><SearchForm base="/admin/moderation" value={sp.q} label="Title, listing ID or seller email" /></PageHeader>
      <FilterTabs base="/admin/moderation" current={status ?? "ALL"} params={{ q: sp.q }} options={[...(["PENDING_REVIEW", "ACTIVE", "REJECTED", "REMOVED"] as const).map((s) => ({ value: s, label: statusLabel(s) })), { value: "ALL", label: "All" }]} />
      {list.items.length ? <ul className="grid gap-5">{list.items.map((l) => (
        <li key={l.id} className="rounded-xl border border-line bg-surface p-5">
          <div className="flex flex-wrap items-start justify-between gap-3"><div><h2 className="text-lg"><Link href={`/l/${l.slug}`} className="hover:underline">{l.title}</Link></h2><p className="text-muted">{formatMoney(l.priceMinor, l.currency)}, {CONDITION_LABELS[l.condition]}, {l.category.name}, {l.city}</p></div><Status value={l.status} /></div>
          {l.media.length > 0 && <div className="mt-4 flex gap-2 overflow-x-auto">{l.media.map((m) => m.kind === "IMAGE" ? <span key={m.id} className="relative size-28 shrink-0 overflow-hidden rounded-lg bg-sunken"><Photo src={m.url} alt={`Photo of ${l.title}`} sizes="112px" /></span> : <video key={m.id} src={m.url} controls preload="metadata" className="h-28 rounded-lg" aria-label={`Video of ${l.title}`} />)}</div>}
          {l.media.some((m) => parseMarks(m.marks).length) && <p className="mt-3">Damage marked: {l.media.flatMap((m) => parseMarks(m.marks).map((k) => k.note)).join("; ")}</p>}
          {l.moderationFlags.length > 0 && <div className="mt-3 flex flex-wrap gap-2">{l.moderationFlags.map((f) => <Badge key={f} tone="danger">{flag(f)}</Badge>)}</div>}
          <p className="mt-3 line-clamp-4 break-words whitespace-pre-line">{l.description}</p>
          <p className="mt-3 text-[0.95rem] text-muted">By {l.seller.sellerProfile?.displayName ?? l.seller.name}, joined {formatDate(l.seller.createdAt)}.{l.submittedAt && ` Submitted ${timeAgo(l.submittedAt)}.`}{l.moderation[0]?.reason && ` Last decision: ${l.moderation[0].reason}`}</p>
          <div className="mt-4"><ModerationButtons id={l.id} status={l.status} title={l.title} /></div>
        </li>
      ))}</ul> : <Empty title={status === "PENDING_REVIEW" ? "The queue is empty" : "No listings match"}>{status === "PENDING_REVIEW" ? "New listings show up here for review." : "Try another search or filter."}</Empty>}
      <Pagination page={list.page} pages={list.pages} base="/admin/moderation" params={{ status: status ?? "ALL", q: sp.q }} />
    </>
  );
}
