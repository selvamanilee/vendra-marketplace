import "server-only";
import { market } from "@/config/brand";
import { Prisma } from "@/generated/prisma/client";
import { db } from "@/lib/db";
import { assertCan, can, type Actor } from "@/modules/identity/domain";
import { fillDays, percentChange } from "./domain";

type Row = { day: string; value: number };
const today = () => new Intl.DateTimeFormat("en-CA", { timeZone: market.timeZone }).format(new Date());
const since = (days: number) => new Date(Date.now() - days * 86_400_000);
/** Buckets a UTC timestamp by local calendar day. */
const localDay = (column: Prisma.Sql) => Prisma.sql`to_char(${column} AT TIME ZONE 'utc' AT TIME ZONE ${market.timeZone}, 'YYYY-MM-DD')`;

/** A sale counts once the order is firm and was not cancelled. */
const SOLD = Prisma.sql`"status" IN ('CONFIRMED', 'DISPATCHED', 'COMPLETED')`;

/** What is waiting for the seller to act. */
export async function getSellerToDo(actor: Actor) {
  assertCan(actor, "seller:portal");
  const sellerId = actor.id;
  const [requests, dispatch, rejected] = await Promise.all([
    db.purchaseRequest.count({ where: { sellerId, status: "PENDING", expiresAt: { gt: new Date() } } }),
    db.order.count({ where: { sellerId, status: "CONFIRMED" } }),
    db.listing.count({ where: { sellerId, status: "REJECTED" } }),
  ]);
  return { requests, dispatch, rejected };
}

export async function getSellerAnalytics(actor: Actor, days = 30) {
  assertCan(actor, "seller:portal");
  const id = actor.id;
  const [views, sales, totals, before, open, top, listings] = await Promise.all([
    db.$queryRaw<Row[]>`SELECT to_char(s."date", 'YYYY-MM-DD') AS day, sum(s."views")::int AS value FROM "ListingDailyStat" s JOIN "Listing" l ON l."id" = s."listingId" WHERE l."sellerId" = ${id} AND s."date" >= ${since(days)} GROUP BY 1`,
    db.$queryRaw<Row[]>`SELECT ${localDay(Prisma.sql`"createdAt"`)} AS day, sum("totalMinor")::float8 AS value FROM "Order" WHERE "sellerId" = ${id} AND ${SOLD} AND "createdAt" >= ${since(days)} GROUP BY 1`,
    db.$queryRaw<{ n: number; total: number }[]>`SELECT count(*)::int AS n, coalesce(sum("totalMinor"), 0)::float8 AS total FROM "Order" WHERE "sellerId" = ${id} AND ${SOLD} AND "createdAt" >= ${since(days)}`,
    db.$queryRaw<{ n: number; total: number }[]>`SELECT count(*)::int AS n, coalesce(sum("totalMinor"), 0)::float8 AS total FROM "Order" WHERE "sellerId" = ${id} AND ${SOLD} AND "createdAt" >= ${since(days * 2)} AND "createdAt" < ${since(days)}`,
    getSellerToDo(actor),
    db.listing.findMany({ where: { sellerId: id, status: { not: "REMOVED" }, viewCount: { gt: 0 } }, orderBy: { viewCount: "desc" }, take: 5, select: { id: true, title: true, slug: true, viewCount: true, _count: { select: { wishlistedBy: true, conversations: true } } } }),
    db.listing.count({ where: { sellerId: id, status: "ACTIVE" } }),
  ]);
  const viewSeries = fillDays(views, days, today());
  return {
    days, views: viewSeries, sales: fillDays(sales, days, today()), viewTotal: viewSeries.reduce((s, d) => s + d.value, 0),
    orders: totals[0]!.n, revenueMinor: totals[0]!.total, revenueChange: percentChange(totals[0]!.total, before[0]!.total),
    toDo: open, top, activeListings: listings,
  };
}

export async function getBuyerSummary(actor: Actor) {
  assertCan(actor, "buyer:portal");
  const buyerId = actor.id;
  const [toPay, incoming, requests, saved, spent] = await Promise.all([
    db.order.findMany({ where: { buyerId, status: "AWAITING_PAYMENT" }, orderBy: { paymentDueAt: "asc" }, take: 5 }),
    db.order.findMany({ where: { buyerId, status: { in: ["CONFIRMED", "DISPATCHED"] } }, orderBy: { updatedAt: "desc" }, take: 5 }),
    db.purchaseRequest.count({ where: { buyerId, status: "PENDING", expiresAt: { gt: new Date() } } }),
    db.wishlistItem.count({ where: { userId: buyerId, listing: { status: { not: "REMOVED" } } } }),
    db.$queryRaw<{ n: number; total: number }[]>`SELECT count(*)::int AS n, coalesce(sum("totalMinor"), 0)::float8 AS total FROM "Order" WHERE "buyerId" = ${buyerId} AND ${SOLD}`,
  ]);
  return { toPay, incoming, requests, saved, purchases: spent[0]!.n, spentMinor: spent[0]!.total };
}

export async function getAdminQueues(actor: Actor) {
  assertCan(actor, "admin:portal");
  const now = new Date();
  const open = { in: ["OPEN", "IN_REVIEW"] as ("OPEN" | "IN_REVIEW")[] };
  const [moderation, reports, complaints, overdue, payouts, refunds, mismatched] = await Promise.all([
    db.listing.count({ where: { status: "PENDING_REVIEW" } }), db.report.count({ where: { status: open } }), db.complaint.count({ where: { status: open } }),
    db.complaint.count({ where: { status: open, OR: [{ resolveBy: { lt: now } }, { acknowledgedAt: null, acknowledgeBy: { lt: now } }] } }),
    db.sellerPayoutAccount.count({ where: { status: "REQUESTED" } }), db.refund.count({ where: { status: "FAILED" } }), db.payment.count({ where: { status: "MISMATCH" } }),
  ]);
  return { moderation, reports, complaints, overdue, payouts, refunds, mismatched };
}

/** Business figures are for administrators; moderators see only the queues. */
export async function getAdminAnalytics(actor: Actor, days = 30) {
  if (!can(actor, "admin:orders")) return null;
  const [volume, signups, now, before, users, sellers, active, categories] = await Promise.all([
    db.$queryRaw<Row[]>`SELECT ${localDay(Prisma.sql`"createdAt"`)} AS day, sum("totalMinor")::float8 AS value FROM "Order" WHERE ${SOLD} AND "createdAt" >= ${since(days)} GROUP BY 1`,
    db.$queryRaw<Row[]>`SELECT ${localDay(Prisma.sql`"createdAt"`)} AS day, count(*)::int AS value FROM "User" WHERE "createdAt" >= ${since(days)} GROUP BY 1`,
    db.$queryRaw<{ n: number; total: number; online: number; fees: number }[]>`SELECT count(*)::int AS n, coalesce(sum("totalMinor"), 0)::float8 AS total, coalesce(sum("totalMinor") FILTER (WHERE "paymentMethod" = 'ONLINE'), 0)::float8 AS online, coalesce(sum("platformFeeMinor"), 0)::float8 AS fees FROM "Order" WHERE ${SOLD} AND "createdAt" >= ${since(days)}`,
    db.$queryRaw<{ total: number }[]>`SELECT coalesce(sum("totalMinor"), 0)::float8 AS total FROM "Order" WHERE ${SOLD} AND "createdAt" >= ${since(days * 2)} AND "createdAt" < ${since(days)}`,
    db.user.count({ where: { status: "ACTIVE" } }), db.user.count({ where: { status: "ACTIVE", roles: { has: "SELLER" } } }), db.listing.count({ where: { status: "ACTIVE" } }),
    db.$queryRaw<{ name: string; value: number }[]>`SELECT coalesce(p."name", c."name") AS name, count(*)::int AS value FROM "Listing" l JOIN "Category" c ON c."id" = l."categoryId" LEFT JOIN "Category" p ON p."id" = c."parentId" WHERE l."status" = 'ACTIVE' GROUP BY 1 ORDER BY 2 DESC LIMIT 8`,
  ]);
  return {
    days, volume: fillDays(volume, days, today()), signups: fillDays(signups, days, today()), orders: now[0]!.n, volumeMinor: now[0]!.total, onlineMinor: now[0]!.online,
    feesMinor: now[0]!.fees, volumeChange: percentChange(now[0]!.total, before[0]!.total), users, sellers, active, categories,
  };
}
