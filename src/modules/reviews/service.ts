import "server-only";
import type { z } from "zod";
import { db, isUniqueViolation, type Tx } from "@/lib/db";
import { conflict, notFound } from "@/lib/errors";
import { paged, window, type PageInput } from "@/lib/pagination";
import { audit } from "@/modules/audit/service";
import { assertCan, type Actor } from "@/modules/identity/domain";
import { notify } from "@/modules/notifications/service";
import { canReview } from "@/modules/orders/domain";
import type { reviewSchema } from "./schemas";

/** Recomputed from the source rows, so hiding or restoring a review can never drift. */
async function refreshRating(tx: Tx, sellerId: string) {
  const { _sum, _count } = await tx.review.aggregate({ where: { subjectId: sellerId, ofSeller: true, isHidden: false }, _sum: { rating: true }, _count: true });
  await tx.sellerProfile.updateMany({ where: { userId: sellerId }, data: { ratingSum: _sum.rating ?? 0, ratingCount: _count } });
}

export async function writeReview(actor: Actor, orderId: string, input: z.output<typeof reviewSchema>) {
  const order = await db.order.findFirst({ where: { id: orderId, OR: [{ buyerId: actor.id }, { sellerId: actor.id }] } });
  if (!order) throw notFound("Order");
  if (!canReview(order)) throw conflict("You can leave a review once the order is complete.");
  const ofSeller = order.buyerId === actor.id;
  const subjectId = ofSeller ? order.sellerId : order.buyerId;
  try {
    const review = await db.$transaction(async (tx) => {
      const review = await tx.review.create({ data: { orderId, authorId: actor.id, subjectId, ofSeller, ...input } });
      if (ofSeller) await refreshRating(tx, subjectId);
      return review;
    });
    await notify({ userId: subjectId, type: "review", channel: "orders", title: "You have a new review", body: `${actor.name} gave you ${input.rating} out of 5 for “${order.itemTitle}”.`, href: ofSeller ? "/seller/reviews" : `/buyer/orders/${orderId}` });
    return { id: review.id };
  } catch (error) {
    if (isUniqueViolation(error)) throw conflict("You already reviewed this order.");
    throw error;
  }
}

export async function getSellerReviews(sellerId: string, page: PageInput) {
  const where = { subjectId: sellerId, ofSeller: true, isHidden: false };
  const [rows, total] = await Promise.all([
    db.review.findMany({ where, orderBy: { createdAt: "desc" }, ...window(page), include: { author: { select: { name: true } }, order: { select: { itemTitle: true } } } }),
    db.review.count({ where }),
  ]);
  // First name only: reviews are public.
  return paged(rows.map((r) => ({ id: r.id, rating: r.rating, comment: r.comment, createdAt: r.createdAt, author: r.author.name.split(" ")[0]!, item: r.order.itemTitle })), total, page);
}

export const getWrittenReviews = (actor: Actor) =>
  db.review.findMany({ where: { authorId: actor.id }, orderBy: { createdAt: "desc" }, take: 100, include: { order: { select: { id: true, itemTitle: true } } } });

export const getOrdersToReview = (actor: Actor) =>
  db.order.findMany({ where: { buyerId: actor.id, status: "COMPLETED", reviews: { none: { authorId: actor.id } } }, orderBy: { completedAt: "desc" }, take: 20, select: { id: true, itemTitle: true, itemImageUrl: true, completedAt: true } });

export async function setReviewHidden(actor: Actor, id: string, hidden: boolean) {
  assertCan(actor, "admin:moderate");
  await db.$transaction(async (tx) => {
    const review = await tx.review.update({ where: { id }, data: { isHidden: hidden } }).catch(() => { throw notFound("Review"); });
    if (review.ofSeller) await refreshRating(tx, review.subjectId);
    await audit({ actorId: actor.id, action: hidden ? "review.hidden" : "review.restored", entityType: "Review", entityId: id }, tx);
  });
  return { hidden };
}

export async function listReviewsForAdmin(actor: Actor, filter: PageInput & { hidden?: boolean }) {
  assertCan(actor, "admin:moderate");
  const where = filter.hidden === undefined ? {} : { isHidden: filter.hidden };
  const [items, total] = await Promise.all([
    db.review.findMany({ where, orderBy: { createdAt: "desc" }, ...window(filter), include: { author: { select: { name: true } }, subject: { select: { name: true } }, order: { select: { itemTitle: true } } } }),
    db.review.count({ where }),
  ]);
  return paged(items, total, filter);
}
