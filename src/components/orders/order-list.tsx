import Link from "next/link";
import { Photo } from "@/components/listings/card";
import { Empty, FilterTabs, Pagination, Status, statusLabel } from "@/components/ui/display";
import type { ReactNode } from "react";
import { formatDate } from "@/lib/format";
import { formatMoney } from "@/lib/money";
import type { listOrders } from "@/modules/orders/service";

type Orders = Awaited<ReturnType<typeof listOrders>>;
export type OrderRow = Pick<Orders["items"][number], "id" | "itemTitle" | "itemImageUrl" | "number" | "totalMinor" | "currency" | "status" | "createdAt"> & { who?: string };

export const OrderRows = ({ orders, base }: { orders: OrderRow[]; base: string }) => (
  <ul className="overflow-hidden rounded-xl border border-line bg-surface">{orders.map((o) => (
    <li key={o.id} className="border-t border-line first:border-0"><Link href={`${base}/${o.id}`} className="flex items-center gap-4 p-4 hover:bg-sunken">
      <span className="relative size-16 shrink-0 overflow-hidden rounded-lg bg-sunken"><Photo src={o.itemImageUrl} alt="" sizes="64px" /></span>
      <span className="min-w-0 flex-1"><span className="line-clamp-2 font-semibold">{o.itemTitle}</span><span className="block text-[0.95rem] text-muted">{o.who && `${o.who}, `}{formatDate(o.createdAt)}<span className="max-sm:hidden">, {o.number}</span></span></span>
      <span className="flex shrink-0 flex-col items-end gap-1.5"><span className="tabular font-semibold">{formatMoney(o.totalMinor, o.currency)}</span><Status value={o.status} /></span>
    </Link></li>
  ))}</ul>
);

const STATUSES = ["AWAITING_PAYMENT", "CONFIRMED", "DISPATCHED", "COMPLETED", "CANCELLED"];
export function OrderList({ orders, base, as, status, params, empty }: { orders: Orders; base: string; as: "buyer" | "seller" | "admin"; status?: string; params?: Record<string, string | undefined>; empty: ReactNode }) {
  const name = (o: Orders["items"][number]) => as === "seller" ? o.buyer.name : (o.seller.sellerProfile?.displayName ?? o.seller.name);
  return (
    <>
      <FilterTabs base={base} current={status} params={params} options={[{ value: "", label: "All" }, ...STATUSES.map((s) => ({ value: s, label: statusLabel(s) }))]} />
      {orders.items.length ? <OrderRows base={base} orders={orders.items.map((o) => ({ ...o, who: as === "admin" ? `${o.buyer.name} from ${name(o)}` : name(o) }))} /> : status ? <Empty title="No orders here">Choose another filter to see the rest.</Empty> : empty}
      <Pagination page={orders.page} pages={orders.pages} base={base} params={{ ...params, status }} />
    </>
  );
}
