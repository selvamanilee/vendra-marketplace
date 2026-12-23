import "server-only";
import type { z } from "zod";
import { market } from "@/config/brand";
import type { Fulfilment, OrderStatus, PaymentMethod } from "@/generated/prisma/enums";
import type { Prisma } from "@/generated/prisma/client";
import { readableCode } from "@/lib/crypto";
import { db, type Tx } from "@/lib/db";
import { conflict, notFound } from "@/lib/errors";
import { logger } from "@/lib/logger";
import { formatMoney, MAX_PRICE_MINOR, splitFee } from "@/lib/money";
import { paged, window, type PageInput } from "@/lib/pagination";
import { snapshotAddress } from "@/modules/addresses/service";
import { audit } from "@/modules/audit/service";
import { assertCan, assertVerified, can, type Actor } from "@/modules/identity/domain";
import { releaseStock, reserveStock, settleSold } from "@/modules/listings/repository";
import { assertNotBlocked } from "@/modules/messaging/blocks";
import { notify } from "@/modules/notifications/service";
import { dispatchRefund, openRefundsForCancellation, syncPayment } from "@/modules/payments/service";
import { hasActivePayoutAccount } from "@/modules/sellers/service";
import { getSetting } from "@/modules/settings/service";
import { allowedActions, revealsAddress, type OrderAction, type OrderParty } from "./domain";
import { lockOrder, recordEvent } from "./lifecycle";
import type { buyNowSchema } from "./schemas";

type NewOrder = {
  listingId: string; buyerId: string; quantity: number; unitPriceMinor: number; paymentMethod: PaymentMethod; fulfilment: Fulfilment;
  shippingAddress: Prisma.InputJsonValue | null; requestId?: string; paymentWindowMinutes: number; actorId: string;
};

/** Reserves stock and writes the order. The conditional update makes overselling impossible. */
export async function placeOrder(tx: Tx, input: NewOrder) {
  const commerce = await getSetting("commerce");
  if (!(await reserveStock(tx, input.listingId, input.quantity))) throw conflict("This item was just reserved by someone else, or there are not enough left.");
  const listing = await tx.listing.findUniqueOrThrow({ where: { id: input.listingId }, include: { media: { where: { kind: "IMAGE" }, orderBy: { position: "asc" }, take: 1 } } });
  const online = input.paymentMethod === "ONLINE";
  const totalMinor = input.unitPriceMinor * input.quantity;
  if (totalMinor > MAX_PRICE_MINOR) throw conflict("This order is above the ₹2 crore limit. Arrange it with the seller directly.");
  const order = await tx.order.create({
    data: {
      number: readableCode("VN"), listingId: listing.id, buyerId: input.buyerId, sellerId: listing.sellerId, requestId: input.requestId,
      itemTitle: listing.title, itemImageUrl: listing.media[0]?.url, unitPriceMinor: input.unitPriceMinor, quantity: input.quantity, totalMinor,
      platformFeeMinor: online ? splitFee(totalMinor, commerce.platformFeeBps).feeMinor : 0, currency: listing.currency,
      paymentMethod: input.paymentMethod, fulfilment: input.fulfilment, ...(input.shippingAddress !== null && { shippingAddress: input.shippingAddress }),
      status: online ? "AWAITING_PAYMENT" : "CONFIRMED",
      ...(online ? { paymentDueAt: new Date(Date.now() + input.paymentWindowMinutes * 60_000) } : { confirmedAt: new Date() }),
    },
  });
  await recordEvent(tx, order.id, "created", input.buyerId);
  if (input.requestId) await recordEvent(tx, order.id, "confirmed", input.actorId);
  await audit({ actorId: input.actorId, action: "order.created", entityType: "Order", entityId: order.id, metadata: { number: order.number, totalMinor, method: input.paymentMethod } }, tx);
  return order;
}

/** Buys at the asking price and pays online. Offers and direct deals go through a purchase request. */
export async function buyNow(actor: Actor, input: z.output<typeof buyNowSchema>) {
  assertCan(actor, "buyer:purchase");
  assertVerified(actor);
  await expireOrdersFor(input.listingId);
  const listing = await db.listing.findFirst({ where: { id: input.listingId, status: "ACTIVE" }, include: { seller: { select: { status: true } } } });
  if (!listing || listing.seller.status !== "ACTIVE") throw notFound("Listing");
  if (listing.sellerId === actor.id) throw conflict("This is your own listing.");
  await assertNotBlocked(actor.id, listing.sellerId);
  const commerce = await getSetting("commerce");
  if (!listing.allowOnline || !commerce.onlinePaymentsEnabled || !(await hasActivePayoutAccount(listing.sellerId))) throw conflict("This seller does not accept online payment for this item.");
  // Unpaid reservations keep items away from other buyers, so each person can hold only a few.
  const holding = await db.order.count({ where: { buyerId: actor.id, status: "AWAITING_PAYMENT" } });
  if (holding >= 5) throw conflict("Pay for or cancel your unpaid orders before starting another.");
  const shippingAddress = input.fulfilment === "DELIVERY" ? await snapshotAddress(actor, input.addressId!) : null;
  const order = await db.$transaction((tx) =>
    placeOrder(tx, { listingId: listing.id, buyerId: actor.id, quantity: input.quantity, unitPriceMinor: listing.priceMinor, paymentMethod: "ONLINE", fulfilment: input.fulfilment, shippingAddress, paymentWindowMinutes: commerce.paymentWindowMinutes, actorId: actor.id }));
  return { id: order.id, number: order.number };
}

const partyOf = (actor: Actor, order: { buyerId: string; sellerId: string }): OrderParty | null =>
  order.buyerId === actor.id ? "buyer" : order.sellerId === actor.id ? "seller" : can(actor, "admin:orders") ? "admin" : null;

export async function actOnOrder(actor: Actor, orderId: string, action: OrderAction, note: string | null) {
  const { order, party, refunds } = await db.$transaction(async (tx) => {
    const order = await lockOrder(tx, orderId);
    const party = partyOf(actor, order);
    if (!party) throw notFound("Order");
    if (!allowedActions(order, party).includes(action)) throw conflict("This order changed since you opened it. Reload the page.");
    let refunds: string[] = [];
    if (action === "cancel") refunds = await cancel(tx, order, actor.id, note!, "cancelled");
    if (action === "dispatch") {
      await tx.order.update({ where: { id: orderId }, data: { status: "DISPATCHED", dispatchedAt: new Date(), trackingInfo: note } });
      await recordEvent(tx, orderId, "dispatched", actor.id, note);
      await settleSold(tx, order.listingId);
    }
    if (action === "complete") {
      await tx.order.update({ where: { id: orderId }, data: { status: "COMPLETED", completedAt: new Date() } });
      await recordEvent(tx, orderId, "completed", actor.id, note);
    }
    if (action === "mark-paid") {
      await tx.order.update({ where: { id: orderId }, data: { paymentStatus: "PAID" } });
      await recordEvent(tx, orderId, "paid-direct", actor.id, note);
    }
    await audit({ actorId: actor.id, action: `order.${action}`, entityType: "Order", entityId: orderId, metadata: { party, note } }, tx);
    return { order, party, refunds };
  });
  for (const id of refunds) await dispatchRefund(id);

  const item = `“${order.itemTitle}”`;
  const messages: Record<OrderAction, [string, string]> = {
    cancel: ["Order cancelled", `Order ${order.number} for ${item} was cancelled: ${note}.${refunds.length ? " The payment is being refunded." : ""}`],
    dispatch: ["Your order is on its way", `The seller handed over or shipped ${item}.${note ? ` ${note}.` : ""} Confirm once you have it.`],
    complete: ["The buyer received the item", `${item} is complete. You can now review the buyer.`],
    "mark-paid": ["Payment confirmed", `The seller confirmed your payment for ${item}.`],
  };
  const [title, body] = messages[action];
  const tell = (to: "buyer" | "seller") => notify({ userId: to === "buyer" ? order.buyerId : order.sellerId, type: "order", channel: "orders", title, body, href: `/${to}/orders/${orderId}` });
  if (party !== "buyer") await tell("buyer");
  if (party !== "seller") await tell("seller");
  return { id: orderId };
}

async function cancel(tx: Tx, order: Awaited<ReturnType<typeof lockOrder>>, actorId: string | null, reason: string, event: "cancelled" | "expired") {
  await tx.order.update({ where: { id: order.id }, data: { status: "CANCELLED", cancelledAt: new Date(), cancelReason: reason, cancelledById: actorId, paymentDueAt: null } });
  await recordEvent(tx, order.id, event, actorId, reason);
  await releaseStock(tx, order.listingId, order.quantity);
  return openRefundsForCancellation(tx, order, reason, actorId);
}

/** Closes overdue unpaid orders. The gateway is asked first, in case the buyer did pay. */
export async function expireOrders(where: Prisma.OrderWhereInput = {}, take = 100): Promise<number> {
  const overdue = await db.order.findMany({ where: { ...where, status: "AWAITING_PAYMENT", paymentDueAt: { lt: new Date() } }, include: { payments: { where: { status: "PENDING" } } }, take });
  let expired = 0;
  for (const { id, payments } of overdue) {
    try {
      for (const p of payments) await syncPayment(p.id, "expiry");
    } catch (error) {
      // Unknown is not unpaid: leave the order for the next run unless it is long overdue.
      logger.warn("expiry check failed", { orderId: id, error });
      const { paymentDueAt } = await db.order.findUniqueOrThrow({ where: { id } });
      if (paymentDueAt && paymentDueAt > new Date(Date.now() - 6 * 3600_000)) continue;
    }
    const order = await db.$transaction(async (tx) => {
      const order = await lockOrder(tx, id);
      if (order.status !== "AWAITING_PAYMENT" || !order.paymentDueAt || order.paymentDueAt > new Date()) return null;
      await cancel(tx, order, null, "The payment window closed", "expired");
      return order;
    });
    if (!order) continue;
    expired++;
    await notify({ userId: order.buyerId, type: "order", channel: "orders", title: "Your order expired", body: `“${order.itemTitle}” was not paid for in time, so it is available to others again.`, href: `/buyer/orders/${id}` });
  }
  return expired;
}
export const expireOrdersFor = (listingId: string) => expireOrders({ listingId }, 5);

/** Completes orders the buyer never confirmed. No money moves: sellers were already paid by the provider. */
export async function autoCompleteOrders(take = 200): Promise<number> {
  const { autoCompleteDays } = await getSetting("commerce");
  const stale = await db.order.findMany({ where: { status: "DISPATCHED", dispatchedAt: { lt: new Date(Date.now() - autoCompleteDays * 86_400_000) } }, select: { id: true }, take });
  for (const { id } of stale) {
    await db.$transaction(async (tx) => {
      const order = await lockOrder(tx, id);
      if (order.status !== "DISPATCHED") return;
      await tx.order.update({ where: { id }, data: { status: "COMPLETED", completedAt: new Date() } });
      await recordEvent(tx, id, "auto-completed");
    });
  }
  return stale.length;
}

// ── Reads ───────────────────────────────────────────────────────────

export async function getOrder(actor: Actor, orderId: string) {
  const order = await db.order.findUnique({
    where: { id: orderId },
    include: {
      events: { orderBy: { createdAt: "asc" } }, listing: { select: { slug: true } },
      payments: { orderBy: { createdAt: "desc" } }, refunds: { orderBy: { createdAt: "desc" } }, reviews: true,
      buyer: { select: { id: true, name: true, phone: true } },
      seller: { select: { id: true, name: true, phone: true, sellerProfile: { select: { displayName: true, slug: true, type: true, legalName: true, businessAddress: true, supportEmail: true, supportPhone: true } } } },
    },
  });
  const party = order && partyOf(actor, order);
  if (!order || !party) throw notFound("Order");
  const revealed = revealsAddress(order.status) || party === "buyer";
  return {
    ...order,
    shippingAddress: revealed ? (order.shippingAddress as Awaited<ReturnType<typeof snapshotAddress>> | null) : null,
    // Phone numbers are exchanged only once both sides have committed.
    buyer: { ...order.buyer, phone: revealsAddress(order.status) ? order.buyer.phone : null },
    seller: { ...order.seller, phone: revealsAddress(order.status) ? order.seller.phone : null },
    payments: order.payments.map((p) => ({ id: p.id, provider: p.provider, status: p.status, amountMinor: p.amountMinor, sellerShareMinor: party === "buyer" ? null : p.sellerShareMinor, method: p.method, failureReason: p.failureReason, createdAt: p.createdAt, capturedAt: p.capturedAt, providerPaymentId: party === "admin" ? p.providerPaymentId : null })),
    party, actions: allowedActions(order, party), myReview: order.reviews.find((r) => r.authorId === actor.id) ?? null,
  };
}

export async function listOrders(actor: Actor, as: "buyer" | "seller" | "admin", filter: PageInput & { status?: OrderStatus; q?: string }) {
  assertCan(actor, as === "buyer" ? "buyer:portal" : as === "seller" ? "seller:portal" : "admin:orders");
  const where: Prisma.OrderWhereInput = {
    ...(as === "buyer" && { buyerId: actor.id }), ...(as === "seller" && { sellerId: actor.id }),
    ...(filter.status && { status: filter.status }),
    ...(filter.q && { OR: [{ number: { equals: filter.q, mode: "insensitive" } }, { itemTitle: { contains: filter.q, mode: "insensitive" } }] }),
  };
  const [items, total] = await Promise.all([
    db.order.findMany({ where, orderBy: { createdAt: "desc" }, ...window(filter), omit: { shippingAddress: true }, include: { buyer: { select: { name: true } }, seller: { select: { name: true, sellerProfile: { select: { displayName: true } } } } } }),
    db.order.count({ where }),
  ]);
  return paged(items, total, filter);
}

export const describeTotal = (o: { totalMinor: number; currency: string }) => formatMoney(o.totalMinor, o.currency || market.currency);
