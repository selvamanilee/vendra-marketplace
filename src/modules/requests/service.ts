import "server-only";
import type { z } from "zod";
import { Prisma } from "@/generated/prisma/client";
import type { PurchaseRequestStatus } from "@/generated/prisma/enums";
import { db, isUniqueViolation } from "@/lib/db";
import { conflict, invalid, notFound } from "@/lib/errors";
import { formatMoney } from "@/lib/money";
import { paged, window, type PageInput } from "@/lib/pagination";
import { snapshotAddress } from "@/modules/addresses/service";
import { audit } from "@/modules/audit/service";
import { assertCan, assertVerified, type Actor } from "@/modules/identity/domain";
import { assertNotBlocked } from "@/modules/messaging/blocks";
import { notify } from "@/modules/notifications/service";
import { expireOrdersFor, placeOrder } from "@/modules/orders/service";
import { hasActivePayoutAccount } from "@/modules/sellers/service";
import { getSetting } from "@/modules/settings/service";
import type { purchaseRequestSchema, respondSchema } from "./schemas";

export async function createRequest(actor: Actor, input: z.output<typeof purchaseRequestSchema>) {
  assertCan(actor, "buyer:purchase");
  assertVerified(actor);
  const listing = await db.listing.findFirst({ where: { id: input.listingId, status: "ACTIVE" }, include: { seller: { select: { status: true } } } });
  if (!listing || listing.seller.status !== "ACTIVE") throw notFound("Listing");
  if (listing.sellerId === actor.id) throw conflict("This is your own listing.");
  await assertNotBlocked(actor.id, listing.sellerId);
  if (input.quantity > listing.quantity) throw invalid("There are not that many left.", { quantity: `Only ${listing.quantity} available` });
  if (!listing.negotiable && input.offer !== listing.priceMinor) throw invalid("The price is fixed.", { offer: `This seller only accepts ${formatMoney(listing.priceMinor)}` });
  if (input.offer > listing.priceMinor) throw invalid("Your offer is above the asking price.", { offer: `The asking price is ${formatMoney(listing.priceMinor)}` });
  if (input.paymentMethod === "DIRECT" && !listing.allowDirect) throw invalid("Choose online payment.", { paymentMethod: "This seller only accepts online payment" });
  if (input.paymentMethod === "ONLINE" && !(listing.allowOnline && (await hasActivePayoutAccount(listing.sellerId)))) throw invalid("Choose direct payment.", { paymentMethod: "This seller does not accept online payment" });
  const commerce = await getSetting("commerce");
  const shippingAddress = input.fulfilment === "DELIVERY" ? await snapshotAddress(actor, input.addressId!) : undefined;
  // An expired request must not block a new one before cron has run.
  await db.purchaseRequest.updateMany({ where: { listingId: listing.id, buyerId: actor.id, status: "PENDING", expiresAt: { lt: new Date() } }, data: { status: "EXPIRED" } });
  try {
    const request = await db.$transaction(async (tx) => {
      const request = await tx.purchaseRequest.create({
        data: {
          listingId: listing.id, buyerId: actor.id, sellerId: listing.sellerId, offerMinor: input.offer, quantity: input.quantity, paymentMethod: input.paymentMethod,
          fulfilment: input.fulfilment, shippingAddress, note: input.note, expiresAt: new Date(Date.now() + commerce.requestExpiryHours * 3600_000),
        },
      });
      await audit({ actorId: actor.id, action: "request.created", entityType: "PurchaseRequest", entityId: request.id, metadata: { listingId: listing.id, offerMinor: input.offer } }, tx);
      return request;
    });
    await notify({ userId: listing.sellerId, type: "request", channel: "orders", title: "Someone wants to buy your item", body: `${actor.name} offered ${formatMoney(input.offer)}${input.quantity > 1 ? ` each for ${input.quantity}` : ""} for “${listing.title}”.`, href: "/seller/requests" });
    return { id: request.id, expiresAt: request.expiresAt };
  } catch (error) {
    if (isUniqueViolation(error)) throw conflict("You already have a request waiting for this seller. Withdraw it to change your offer.");
    throw error;
  }
}

export async function respondToRequest(actor: Actor, id: string, input: z.output<typeof respondSchema>) {
  assertCan(actor, "seller:sell");
  const commerce = await getSetting("commerce");
  const existing = await db.purchaseRequest.findFirst({ where: { id, sellerId: actor.id }, include: { listing: { select: { title: true } }, buyer: { select: { status: true } } } });
  if (!existing) throw notFound("Request");
  if (input.accept) {
    await expireOrdersFor(existing.listingId);
    if (existing.buyer.status !== "ACTIVE") throw conflict("This buyer's account is no longer active.");
    await assertNotBlocked(existing.buyerId, actor.id);
  }
  const order = await db.$transaction(async (tx) => {
    // Claiming the row first makes a double click or a simultaneous withdrawal harmless.
    const { count } = await tx.purchaseRequest.updateMany({
      where: { id, status: "PENDING", expiresAt: { gt: new Date() } }, data: { status: input.accept ? "ACCEPTED" : "DECLINED", responseNote: input.note, respondedAt: new Date() },
    });
    if (!count) throw conflict("This request was withdrawn, expired or already answered.");
    await audit({ actorId: actor.id, action: input.accept ? "request.accepted" : "request.declined", entityType: "PurchaseRequest", entityId: id }, tx);
    if (!input.accept) return null;
    return placeOrder(tx, {
      listingId: existing.listingId, buyerId: existing.buyerId, quantity: existing.quantity, unitPriceMinor: existing.offerMinor, paymentMethod: existing.paymentMethod, fulfilment: existing.fulfilment,
      shippingAddress: existing.shippingAddress as Prisma.InputJsonValue | null, requestId: id, actorId: actor.id,
      // The buyer may not be online when the seller accepts, so they get at least a day to pay.
      paymentWindowMinutes: Math.max(commerce.paymentWindowMinutes, 24 * 60),
    });
  });
  const title = existing.listing.title;
  await notify(order
    ? { userId: existing.buyerId, type: "order", channel: "orders", title: "Your request was accepted", body: order.paymentMethod === "ONLINE" ? `Pay ${formatMoney(order.totalMinor)} for “${title}” within 24 hours to keep it.` : `Arrange payment and handover for “${title}” with the seller.`, href: `/buyer/orders/${order.id}` }
    : { userId: existing.buyerId, type: "request", channel: "orders", title: "Your request was declined", body: `The seller declined your offer for “${title}”.${input.note ? ` They said: ${input.note}` : ""}`, href: "/buyer/requests" });
  return { id, orderId: order?.id ?? null };
}

export async function withdrawRequest(actor: Actor, id: string) {
  const { count } = await db.purchaseRequest.updateMany({ where: { id, buyerId: actor.id, status: "PENDING" }, data: { status: "WITHDRAWN", respondedAt: new Date() } });
  if (!count) throw conflict("This request was already answered or withdrawn.");
  await audit({ actorId: actor.id, action: "request.withdrawn", entityType: "PurchaseRequest", entityId: id });
  return { id };
}

export async function listRequests(actor: Actor, as: "buyer" | "seller", filter: PageInput & { status?: PurchaseRequestStatus }) {
  assertCan(actor, as === "buyer" ? "buyer:portal" : "seller:portal");
  const now = new Date();
  const live: Prisma.PurchaseRequestWhereInput = filter.status === "PENDING" ? { expiresAt: { gt: now } } : {};
  const where: Prisma.PurchaseRequestWhereInput = { ...(as === "buyer" ? { buyerId: actor.id } : { sellerId: actor.id }), ...(filter.status && { status: filter.status }), ...live };
  const [items, total] = await Promise.all([
    db.purchaseRequest.findMany({
      where, orderBy: { createdAt: "desc" }, ...window(filter),
      include: {
        listing: { select: { slug: true, title: true, priceMinor: true, status: true, media: { where: { kind: "IMAGE" }, orderBy: { position: "asc" }, take: 1, select: { url: true } } } },
        buyer: { select: { name: true, createdAt: true } }, seller: { select: { name: true, sellerProfile: { select: { displayName: true, slug: true } } } }, order: { select: { id: true } },
      },
      omit: { shippingAddress: true },
    }),
    db.purchaseRequest.count({ where }),
  ]);
  return paged(items.map((r) => ({ ...r, status: r.status === "PENDING" && r.expiresAt < now ? ("EXPIRED" as const) : r.status })), total, filter);
}

export const expireRequests = async () =>
  (await db.purchaseRequest.updateMany({ where: { status: "PENDING", expiresAt: { lt: new Date() } }, data: { status: "EXPIRED" } })).count;
