import Link from "next/link";
import type { ReactNode } from "react";
import { Photo } from "@/components/listings/card";
import { ActionButton } from "@/components/ui/action";
import { LinkButton } from "@/components/ui/button";
import { Empty, FilterTabs, Pagination, Status } from "@/components/ui/display";
import { FULFILMENT_LABELS, METHOD_LABELS } from "@/config/labels";
import { formatDateTime } from "@/lib/format";
import { formatMoney } from "@/lib/money";
import type { listRequests } from "@/modules/requests/service";
import { AnswerButtons } from "./answer";

type Requests = Awaited<ReturnType<typeof listRequests>>;
export function RequestList({ requests, as, base, status, empty }: { requests: Requests; as: "buyer" | "seller"; base: string; status?: string; empty: ReactNode }) {
  return (
    <>
      <FilterTabs base={base} current={status} options={[{ value: "", label: "All" }, { value: "PENDING", label: "Waiting" }, { value: "ACCEPTED", label: "Accepted" }, { value: "DECLINED", label: "Declined" }]} />
      {requests.items.length ? (
        <ul className="grid gap-4">{requests.items.map((r) => {
          const total = r.offerMinor * r.quantity;
          const lower = r.offerMinor < r.listing.priceMinor;
          return (
            <li key={r.id} className="flex flex-wrap gap-4 rounded-xl border border-line bg-surface p-4">
              <Link href={`/l/${r.listing.slug}`} aria-label={r.listing.title} className="relative size-20 shrink-0 overflow-hidden rounded-lg bg-sunken"><Photo src={r.listing.media[0]?.url} alt="" sizes="80px" /></Link>
              <div className="min-w-[15rem] flex-1">
                <div className="flex flex-wrap items-center justify-between gap-2"><h2 className="text-lg"><Link href={`/l/${r.listing.slug}`} className="hover:underline">{r.listing.title}</Link></h2><Status value={r.status} /></div>
                <p className="mt-1"><strong className="tabular">{formatMoney(total)}</strong>{r.quantity > 1 && ` for ${r.quantity}`}{lower && <span className="text-muted">, asking {formatMoney(r.listing.priceMinor)}{r.quantity > 1 && " each"}</span>}</p>
                <p className="text-muted">{as === "seller" ? `From ${r.buyer.name}. ` : `To ${r.seller.sellerProfile?.displayName ?? r.seller.name}. `}{METHOD_LABELS[r.paymentMethod]}. {FULFILMENT_LABELS[r.fulfilment]}.</p>
                {r.note && <p className="mt-2">“{r.note}”</p>}{r.responseNote && <p className="mt-2 text-muted">Reply: “{r.responseNote}”</p>}
                {r.status === "PENDING" && <p className="mt-1 text-[0.95rem] text-warn">{as === "seller" ? "Answer by" : "The seller can answer until"} {formatDateTime(r.expiresAt)}</p>}
                <div className="mt-3 flex flex-wrap gap-3">
                  {r.status === "PENDING" && as === "seller" && <AnswerButtons id={r.id} title={r.listing.title} online={r.paymentMethod === "ONLINE"} />}
                  {r.status === "PENDING" && as === "buyer" && <ActionButton size="sm" variant="secondary" path={`/purchase-requests/${r.id}`} method="DELETE" success="Request withdrawn">Withdraw</ActionButton>}
                  {r.order && <LinkButton size="sm" variant="secondary" href={`/${as}/orders/${r.order.id}`}>View order</LinkButton>}
                </div>
              </div>
            </li>
          );
        })}</ul>
      ) : status ? <Empty title="No requests here">Choose another filter to see the rest.</Empty> : empty}
      <Pagination page={requests.page} pages={requests.pages} base={base} params={{ status }} />
    </>
  );
}
