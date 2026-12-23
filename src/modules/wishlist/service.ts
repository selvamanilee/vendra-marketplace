import "server-only";
import { db } from "@/lib/db";
import { notFound } from "@/lib/errors";
import { paged, window, type PageInput } from "@/lib/pagination";
import type { Actor } from "@/modules/identity/domain";
import { cardSelect } from "@/modules/listings/repository";

export async function saveToWishlist(actor: Actor, listingId: string) {
  const listing = await db.listing.findFirst({ where: { id: listingId, status: { in: ["ACTIVE", "RESERVED"] } }, select: { priceMinor: true } });
  if (!listing) throw notFound("Listing");
  const key = { userId: actor.id, listingId };
  await db.wishlistItem.upsert({ where: { userId_listingId: key }, create: { ...key, priceMinor: listing.priceMinor }, update: {} });
  return { saved: true };
}

export async function removeFromWishlist(actor: Actor, listingId: string) {
  await db.wishlistItem.deleteMany({ where: { userId: actor.id, listingId } });
  return { saved: false };
}

export async function getWishlist(actor: Actor, page: PageInput) {
  const where = { userId: actor.id, listing: { status: { not: "REMOVED" as const } } };
  const [items, total] = await Promise.all([
    db.wishlistItem.findMany({ where, orderBy: { createdAt: "desc" }, ...window(page), include: { listing: { select: cardSelect } } }),
    db.wishlistItem.count({ where }),
  ]);
  return paged(items, total, page);
}

export const getSavedIds = async (actor: Actor | null, listingIds: string[]) =>
  new Set(actor ? (await db.wishlistItem.findMany({ where: { userId: actor.id, listingId: { in: listingIds } }, select: { listingId: true } })).map((w) => w.listingId) : []);

export const getRecentlyViewed = async (actor: Actor, take = 24) =>
  (await db.recentlyViewed.findMany({
    where: { userId: actor.id, listing: { status: { in: ["ACTIVE", "RESERVED", "SOLD"] } } }, orderBy: { viewedAt: "desc" }, take, include: { listing: { select: cardSelect } },
  })).map((r) => r.listing);

export async function clearRecentlyViewed(actor: Actor) {
  await db.recentlyViewed.deleteMany({ where: { userId: actor.id } });
  return { cleared: true };
}
