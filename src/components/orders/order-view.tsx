import Link from "next/link";
import { Photo } from "@/components/listings/card";
import { LinkButton } from "@/components/ui/button";
import { Facts, Notice, Panel, Stars, Status } from "@/components/ui/display";
import { FULFILMENT_LABELS, METHOD_LABELS, PROVIDER_LABELS } from "@/config/labels";
import { cn, formatDateTime } from "@/lib/format";
import { formatMoney } from "@/lib/money";
import { canPay, canReview, EVENT_LABELS } from "@/modules/orders/domain";
import type { getOrder } from "@/modules/orders/service";
import { OrderActions, RefundButton, ReviewForm } from "./actions";
import { PayPanel } from "./checkout";

type Order = Awaited<ReturnType<typeof getOrder>>;

function guidance(o: Order): string | null {
  const direct = o.paymentMethod === "DIRECT";
  if (o.party === "buyer") {
    if (o.status === "CONFIRMED") return direct ? "Contact the seller to agree when and where. Check the item before you pay." : "You paid. The seller now gets the item ready for you.";
    if (o.status === "DISPATCHED") return "Confirm once you have the item. If something is wrong, talk to the seller first, then file a complaint.";
  }
  if (o.party === "seller") {
    if (o.status === "AWAITING_PAYMENT") return "The buyer is paying. Do not hand over the item yet.";
    if (o.status === "CONFIRMED") return direct ? "Agree a time and place with the buyer. Hand over the item only once you are paid." : "The buyer has paid. Hand over or ship the item, then mark it here.";
    if (o.status === "DISPATCHED") return "The buyer will confirm when they have the item.";
  }
  return null;
}

/** The same order, seen by its buyer, its seller or an administrator. The service decides what each may see. */
export function OrderView({ order: o, needsPhone, payNow, returning }: { order: Order; needsPhone?: boolean; payNow?: boolean; returning?: string }) {
  const captured = o.payments.filter((p) => p.status === "CAPTURED").reduce((s, p) => s + p.amountMinor, 0);
  const refunded = o.refunds.filter((r) => r.status !== "FAILED").reduce((s, r) => s + r.amountMinor, 0);
  const seller = o.seller.sellerProfile;
  const other = o.party === "buyer" ? (seller?.displayName ?? o.seller.name) : o.buyer.name;
  const tip = guidance(o);
  const a = o.shippingAddress;
  const share = o.payments.find((p) => p.status === "CAPTURED")?.sellerShareMinor;
  return (
    <>
      <div className="mb-6"><p className="text-muted">Order {o.number}</p><h1 className="mt-1 text-3xl">{o.itemTitle}</h1><div className="mt-3 flex flex-wrap gap-2"><Status value={o.status} />{o.status !== "AWAITING_PAYMENT" && o.paymentStatus !== "UNPAID" && <Status value={o.paymentStatus} />}{o.status !== "AWAITING_PAYMENT" && o.status !== "CANCELLED" && o.paymentStatus === "UNPAID" && <Status value="UNPAID" />}</div></div>
      {o.party === "buyer" && canPay(o) && <PayPanel orderId={o.id} amountMinor={o.totalMinor} currency={o.currency} dueAt={o.paymentDueAt?.toISOString() ?? null} needsPhone={needsPhone ?? false} autoStart={payNow ?? false} returning={returning} />}
      {tip && <Notice className="mb-6">{tip}</Notice>}
      {o.status === "CANCELLED" && <Notice tone="warn" className="mb-6">Cancelled: {o.cancelReason}.{refunded > 0 && ` ${formatMoney(refunded, o.currency)} is going back to the buyer.`}</Notice>}
      {o.payments.some((p) => p.status === "MISMATCH") && <Notice tone="danger" className="mb-6">The amount received does not match this order. Our team is checking it with the payment provider.</Notice>}
      <div className="mb-6 flex flex-wrap gap-3"><OrderActions id={o.id} actions={o.actions} party={o.party} online={o.paymentMethod === "ONLINE"} paid={captured > refunded} delivery={o.fulfilment === "DELIVERY"} />{o.party !== "buyer" && captured > refunded && o.status !== "CANCELLED" && <RefundButton orderId={o.id} leftMinor={captured - refunded} currency={o.currency} />}{o.party === "buyer" && <LinkButton variant="quiet" href={`/help/complaint?order=${o.number}`}>Get help with this order</LinkButton>}</div>
      <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,1fr)_20rem]">
        <div className="grid min-w-0 gap-6">
          <Panel title="Details">
            <div className="mb-5 flex gap-4"><Link href={`/l/${o.listing.slug}`} aria-label={`View listing: ${o.itemTitle}`} className="relative size-24 shrink-0 overflow-hidden rounded-lg bg-sunken"><Photo src={o.itemImageUrl} alt="" sizes="96px" /></Link><div><p className="tabular text-2xl font-bold">{formatMoney(o.totalMinor, o.currency)}</p><p className="text-muted">{o.quantity > 1 ? `${o.quantity} at ${formatMoney(o.unitPriceMinor, o.currency)} each` : METHOD_LABELS[o.paymentMethod]}</p></div></div>
            <Facts items={[["Payment", METHOD_LABELS[o.paymentMethod]], ["Handover", FULFILMENT_LABELS[o.fulfilment]], ["Placed", formatDateTime(o.createdAt)], ["Tracking", o.trackingInfo], ...(o.party !== "buyer" && o.paymentMethod === "ONLINE" ? [["Platform fee", formatMoney(o.platformFeeMinor, o.currency)], ["Seller share", share ? formatMoney(share, o.currency) : null]] as [string, string | null][] : [])]} />
          </Panel>
          {(o.party !== "seller" || a) && (
            <Panel title={o.party === "buyer" ? "Seller" : "Buyer"}>
              <Facts items={o.party === "buyer" ? [["Name", seller ? <Link key="s" className="text-link underline" href={`/s/${seller.slug}`}>{other}</Link> : other], ["Phone", o.seller.phone], ...(seller?.type === "BUSINESS" ? [["Legal name", seller.legalName], ["Address", seller.businessAddress], ["Support", [seller.supportEmail, seller.supportPhone].filter(Boolean).join(", ")]] as [string, string | null][] : []), ["Deliver to", a && addressText(a)]]
                : [["Name", o.buyer.name], ["Phone", o.buyer.phone], ["Deliver to", a && addressText(a)], ...(o.party === "admin" ? [["Seller", other === o.buyer.name ? (seller?.displayName ?? o.seller.name) : (seller?.displayName ?? o.seller.name)]] as [string, string][] : [])]} />
            </Panel>
          )}
          {o.party === "seller" && !a && <Panel title="Buyer"><Facts items={[["Name", o.buyer.name], ["Phone", o.buyer.phone]]} /></Panel>}
          {(o.payments.length > 0 || o.refunds.length > 0) && (
            <Panel title="Payments"><ul className="grid gap-3">
              {o.payments.map((p) => <li key={p.id} className="flex flex-wrap items-center justify-between gap-2"><span><span className="tabular font-medium">{formatMoney(p.amountMinor, o.currency)}</span> through {PROVIDER_LABELS[p.provider]}{p.method && ` (${p.method})`}<span className="block text-[0.95rem] text-muted">{formatDateTime(p.capturedAt ?? p.createdAt)}{p.failureReason && `. ${p.failureReason}`}{p.providerPaymentId && `. Provider ID ${p.providerPaymentId}`}</span></span><Status value={p.status} /></li>)}
              {o.refunds.map((r) => <li key={r.id} className="flex flex-wrap items-center justify-between gap-2 border-t border-line pt-3"><span><span className="tabular font-medium">{formatMoney(r.amountMinor, o.currency)}</span> refund<span className="block text-[0.95rem] text-muted">{r.reason}</span></span><Status value={r.status} /></li>)}
            </ul></Panel>
          )}
          {o.party !== "admin" && canReview(o) && <Panel title={o.myReview ? "Your review" : `Review ${other}`}>{o.myReview ? <><Stars rating={o.myReview.rating} /><p className="mt-1">{o.myReview.comment}</p></> : <ReviewForm orderId={o.id} who={other} />}</Panel>}
        </div>
        <Panel title="Timeline"><ol className="grid gap-0">{o.events.map((e, i) => <li key={e.id} className="relative pb-5 pl-6 last:pb-0"><span aria-hidden className={cn("absolute top-1.5 left-0 size-2.5 rounded-full", i === o.events.length - 1 ? "bg-marigold ring-4 ring-marigold/30" : "bg-leaf")} />{i < o.events.length - 1 && <span aria-hidden className="absolute top-4 bottom-0 left-[4px] w-0.5 bg-line" />}<span className="block font-medium">{EVENT_LABELS[e.type] ?? e.type}</span>{e.note && <span className="block text-[0.95rem]">{e.note}</span>}<time dateTime={e.createdAt.toISOString()} className="text-[0.95rem] text-muted">{formatDateTime(e.createdAt)}</time></li>)}</ol></Panel>
      </div>
    </>
  );
}
const addressText = (a: NonNullable<Order["shippingAddress"]>) => <>{a.recipient}<br />{a.line1}{a.line2 && <>, {a.line2}</>}<br />{a.city}, {a.state} {a.pincode}<br />{a.phone}</>;
