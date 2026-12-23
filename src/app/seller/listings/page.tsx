import type { Metadata } from "next";
import Link from "next/link";
import { Photo } from "@/components/listings/card";
import { ActionButton } from "@/components/ui/action";
import { LinkButton } from "@/components/ui/button";
import { Empty, FilterTabs, PageHeader, Pagination, Status, statusLabel } from "@/components/ui/display";
import { ListingStatus } from "@/generated/prisma/enums";
import { formatNumber, pluralize } from "@/lib/format";
import { first, oneOf, type SearchParams } from "@/lib/load";
import { formatMoney } from "@/lib/money";
import { pageSchema } from "@/lib/pagination";
import { requirePage } from "@/lib/session";
import { availableActions, EDITABLE } from "@/modules/listings/domain";
import { listOwnListings } from "@/modules/listings/service";
export const metadata: Metadata = { title: "Your listings" };
const SHOWN = ["ACTIVE", "PENDING_REVIEW", "DRAFT", "REJECTED", "RESERVED", "PAUSED", "SOLD", "EXPIRED"] as const;
const DONE = { submit: "Sent for review", pause: "Listing paused", resume: "Listing is live again", "mark-sold": "Marked as sold", renew: "Listing renewed", remove: "Listing deleted" };
export default async function Page({ searchParams }: { searchParams: SearchParams }) {
  const [actor, sp] = [await requirePage("/seller/listings", "seller:portal"), await first(searchParams)];
  const status = oneOf(sp.status, ListingStatus);
  const list = await listOwnListings(actor, { ...pageSchema.parse(sp), status });
  return (
    <>
      <PageHeader title="Your listings"><LinkButton variant="marigold" href="/seller/listings/new">Add a listing</LinkButton></PageHeader>
      <FilterTabs base="/seller/listings" current={status} options={[{ value: "", label: "All" }, ...SHOWN.filter((s) => list.counts[s]).map((s) => ({ value: s, label: statusLabel(s), count: list.counts[s] }))]} />
      {list.items.length ? <ul className="grid gap-4">{list.items.map((l) => (
        <li key={l.id} className="flex flex-wrap gap-4 rounded-xl border border-line bg-surface p-4">
          <span className="relative size-24 shrink-0 overflow-hidden rounded-lg bg-sunken"><Photo src={l.media[0]?.url} alt="" sizes="96px" /></span>
          <div className="min-w-[14rem] flex-1">
            <div className="flex flex-wrap items-center justify-between gap-2"><h2 className="text-lg"><Link href={`/l/${l.slug}`} className="hover:underline">{l.title}</Link></h2><Status value={l.status} /></div>
            <p className="tabular font-semibold">{formatMoney(l.priceMinor, l.currency)}</p>
            <p className="text-[0.95rem] text-muted">{pluralize(l.viewCount, "view")}, {formatNumber(l._count.wishlistedBy)} saved, {pluralize(l._count.conversations, "chat")}{l.quantity > 1 && `, ${l.quantity} in stock`}</p>
            {l.rejectionReason && <p className="mt-1 text-danger">Not approved: {l.rejectionReason}</p>}
            <div className="mt-3 flex flex-wrap gap-2">
              {EDITABLE.includes(l.status) && <LinkButton size="sm" variant="secondary" href={`/seller/listings/${l.id}/edit`}>Edit</LinkButton>}
              {availableActions(l.status).map(({ action, label }) => <ActionButton key={action} size="sm" variant={action === "remove" ? "danger" : action === "submit" ? "primary" : "secondary"} path={`/listings/${l.id}/actions`} body={{ action }} label={`${label} ${l.title}`} success={DONE[action]} confirm={action === "remove" ? { title: "Delete this listing?", body: "Buyers no longer see it and open requests are declined. You cannot undo this.", action: "Delete listing" } : action === "mark-sold" ? { title: "Mark as sold?", body: "The listing closes. You cannot reopen it.", action: "Mark as sold" } : undefined}>{label}</ActionButton>)}
            </div>
          </div>
        </li>
      ))}</ul> : <Empty title={status ? "No listings here" : "List your first item"} action={!status && <LinkButton variant="marigold" href="/seller/listings/new">Add a listing</LinkButton>}>{status ? "Choose another filter to see the rest." : "Good photos and an honest description sell fastest."}</Empty>}
      <Pagination page={list.page} pages={list.pages} base="/seller/listings" params={{ status }} />
    </>
  );
}
