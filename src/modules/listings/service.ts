import "server-only";
import type { z } from "zod";
import { findCity } from "@/config/locations";
import type { Prisma } from "@/generated/prisma/client";
import type { ListingStatus } from "@/generated/prisma/enums";
import { randomToken, slugify } from "@/lib/crypto";
import { db, type Tx } from "@/lib/db";
import { AppError, conflict, invalid, notFound } from "@/lib/errors";
import { paged, window, type PageInput } from "@/lib/pagination";
import { consume } from "@/lib/rate-limit";
import { audit } from "@/modules/audit/service";
import { validateAttributes } from "@/modules/categories/domain";
import { findCategory, getCategoryTree } from "@/modules/categories/service";
import { assertCan, assertVerified, can, type Actor } from "@/modules/identity/domain";
import { MEDIA_LIMITS, parseMarks, photoProblem, type MediaDetail } from "@/modules/media/domain";
import { notify } from "@/modules/notifications/service";
import { hasActivePayoutAccount } from "@/modules/sellers/service";
import { getSetting } from "@/modules/settings/service";
import { canTransition, EDITABLE, needsReview, PUBLIC_STATUSES, reviewFlags, type ListingAction } from "./domain";
import { cardsByIds, cardSelect, searchIds, suggestTitles } from "./repository";
import type { listingSchema, moderationSchema, SearchInput } from "./schemas";

export type { ListingCard } from "./repository";
type ListingInput = z.output<typeof listingSchema>;

// ── Public reads ────────────────────────────────────────────────────

export async function searchListings(input: SearchInput) {
  const tree = await getCategoryTree();
  const found = input.category ? findCategory(tree, (c) => c.slug === input.category) : null;
  const ids = found ? [found.node.id, ...found.node.children.map((c) => c.id)] : input.category ? [] : null;
  const { ids: listingIds, total } = await searchIds(input, ids, found?.node.attributes ?? []);
  return { ...paged(await cardsByIds(listingIds), total, input), category: found };
}

export const suggest = async (q: string) => (q.trim().length < 2 ? [] : suggestTitles(q.trim()));

export const getNewestListings = (take: number) =>
  db.listing.findMany({ where: { status: "ACTIVE" }, orderBy: { publishedAt: "desc" }, take, select: cardSelect });

export async function getListingPage(slug: string, actor: Actor | null) {
  const listing = await db.listing.findUnique({
    where: { slug },
    include: {
      media: { orderBy: { position: "asc" } },
      category: { include: { parent: true } },
      seller: { select: { id: true, createdAt: true, status: true, sellerProfile: true } },
    },
  });
  const privileged = listing && actor && (actor.id === listing.sellerId || can(actor, "admin:moderate"));
  if (!listing || (!privileged && (!PUBLIC_STATUSES.includes(listing.status) || listing.seller.status !== "ACTIVE"))) throw notFound("Listing");
  const tree = await getCategoryTree();
  const attributes = findCategory(tree, (c) => c.id === listing.categoryId)?.node.attributes ?? [];
  const values = listing.attributes as Record<string, string | number>;
  const facts = attributes.filter((a) => values[a.key] !== undefined).map((a) => ({ label: a.label, value: `${values[a.key]}${a.unit ? ` ${a.unit}` : ""}` }));
  const [saved, related, commerce] = await Promise.all([
    actor ? db.wishlistItem.findUnique({ where: { userId_listingId: { userId: actor.id, listingId: listing.id } } }) : null,
    db.listing.findMany({ where: { status: "ACTIVE", categoryId: listing.categoryId, id: { not: listing.id } }, orderBy: { publishedAt: "desc" }, take: 4, select: cardSelect }),
    getSetting("commerce"),
  ]);
  const onlineAvailable = listing.allowOnline && commerce.onlinePaymentsEnabled && (await hasActivePayoutAccount(listing.sellerId));
  return { listing, facts, isSaved: Boolean(saved), related, onlineAvailable, isOwner: actor?.id === listing.sellerId };
}

/** Counts one view per person (or network) per listing per day, and remembers it for the buyer. */
export async function recordView(listingId: string, actor: Actor | null, viewer: string) {
  const listing = await db.listing.findFirst({ where: { id: listingId, status: { in: PUBLIC_STATUSES } }, select: { sellerId: true } });
  if (!listing || listing.sellerId === actor?.id) return { counted: false };
  if (actor) {
    const key = { userId: actor.id, listingId };
    await db.recentlyViewed.upsert({ where: { userId_listingId: key }, create: key, update: { viewedAt: new Date() } });
  }
  try {
    await consume({ name: "view", limit: 1, windowSec: 86_400 }, `${listingId}|${actor?.id ?? viewer}`);
  } catch (e) {
    if (e instanceof AppError) return { counted: false };
    throw e;
  }
  const date = new Date(new Date().toISOString().slice(0, 10));
  await db.$transaction([
    db.listing.update({ where: { id: listingId }, data: { viewCount: { increment: 1 } } }),
    db.listingDailyStat.upsert({ where: { listingId_date: { listingId, date } }, create: { listingId, date, views: 1 }, update: { views: { increment: 1 } } }),
  ]);
  return { counted: true };
}

// ── Selling ─────────────────────────────────────────────────────────

async function prepare(actor: Actor, input: ListingInput) {
  const found = findCategory(await getCategoryTree(), (c) => c.id === input.categoryId);
  if (!found) throw invalid("Choose a category.", { categoryId: "This category is not available" });
  if (found.node.children.length) throw invalid("Choose a more specific category.", { categoryId: "Choose a subcategory" });
  const { values, errors } = validateAttributes(found.node.attributes, input.attributes);
  if (Object.keys(errors).length) throw invalid("Check the highlighted fields.", errors);
  if (input.allowOnline && !(await hasActivePayoutAccount(actor.id))) {
    throw invalid("Set up online payments first.", { allowOnline: "Your payout account is not active yet" });
  }
  return {
    title: input.title, description: input.description, categoryId: input.categoryId, priceMinor: input.price, negotiable: input.negotiable,
    condition: input.condition, quantity: input.quantity, city: input.city, state: findCity(input.city)!.state, locality: input.locality,
    attributes: values, allowDirect: input.allowDirect, allowOnline: input.allowOnline,
  };
}

/** Attaches exactly these uploads, in this order. Anything else is detached and swept later. */
async function attachMedia(tx: Tx, actor: Actor, listingId: string, { mediaIds, mediaDetails }: Pick<ListingInput, "mediaIds" | "mediaDetails">) {
  const assets = await tx.mediaAsset.findMany({ where: { id: { in: mediaIds }, ownerId: actor.id, OR: [{ listingId: null }, { listingId }] } });
  if (assets.length !== new Set(mediaIds).size || assets.length !== mediaIds.length) throw invalid("Some photos are no longer available. Upload them again.", { mediaIds: "Upload the photos again" });
  const videos = assets.filter((a) => a.kind === "VIDEO").length;
  if (videos > MEDIA_LIMITS.videosPerListing) throw invalid("Add one video at most.", { mediaIds: "Add one video at most" });
  const kinds = new Map(assets.map((a) => [a.id, a.kind]));
  const detail = (id: string): MediaDetail => {
    const { view, marks } = mediaDetails[id] ?? { view: null, marks: [] };
    return kinds.get(id) === "VIDEO" ? { view: null, marks: [] } : { view, marks: view === "DAMAGE" ? marks : [] };
  };
  const isSpin = (id: string) => detail(id).view === "SPIN";
  const spin = mediaIds.filter(isSpin);
  if (spin.length > MEDIA_LIMITS.spinFrames) throw invalid("The 360° view has too many pictures.", { mediaIds: `Use ${MEDIA_LIMITS.spinFrames} pictures at most for the 360° view` });
  if (assets.length - videos - spin.length > MEDIA_LIMITS.imagesPerListing) throw invalid(`Add ${MEDIA_LIMITS.imagesPerListing} photos at most.`, { mediaIds: `Add ${MEDIA_LIMITS.imagesPerListing} photos at most` });
  await tx.mediaAsset.updateMany({ where: { listingId, id: { notIn: mediaIds } }, data: { listingId: null } });
  // The cover is always an ordinary photo, so 360° frames go last.
  const ordered = [...mediaIds.filter((id) => !isSpin(id)), ...spin];
  for (const [position, id] of ordered.entries()) await tx.mediaAsset.update({ where: { id }, data: { listingId, position, ...detail(id) } });
}

const detailsOf = (media: { id: string; view: MediaDetail["view"]; marks: unknown }[]) =>
  media.map((m) => ({ id: m.id, view: m.view, marks: parseMarks(m.marks).map(({ x, y, note }) => ({ x, y, note })) }));

/** Sends a listing to review, or publishes it when the rules allow. */
async function submitForReview(tx: Tx, listingId: string): Promise<ListingStatus> {
  const [moderation, commerce] = [await getSetting("moderation"), await getSetting("commerce")];
  const listing = await tx.listing.findUniqueOrThrow({ where: { id: listingId }, include: { media: { where: { kind: "IMAGE" } } } });
  const problem = photoProblem(listing.media);
  if (problem) throw invalid("Your photos need a little more.", { mediaIds: problem });
  const flags = reviewFlags(listing, moderation.blockedKeywords);
  const publish = moderation.mode === "FLAGGED_ONLY" && !flags.length;
  const now = new Date();
  await tx.listing.update({
    where: { id: listingId },
    data: {
      status: publish ? "ACTIVE" : "PENDING_REVIEW", moderationFlags: flags, rejectionReason: null, submittedAt: now,
      ...(publish && { publishedAt: now, expiresAt: new Date(now.getTime() + commerce.listingLifetimeDays * 86_400_000) }),
    },
  });
  if (publish) await tx.moderationAction.create({ data: { listingId, decision: "AUTO_APPROVED" } });
  return publish ? "ACTIVE" : "PENDING_REVIEW";
}

export async function createListing(actor: Actor, input: ListingInput & { submit: boolean }) {
  assertCan(actor, "seller:sell");
  if (input.submit) assertVerified(actor);
  const data = await prepare(actor, input);
  return db.$transaction(async (tx) => {
    const listing = await tx.listing.create({ data: { ...data, sellerId: actor.id, slug: `${slugify(data.title)}-${randomToken().toLowerCase().replace(/[^a-z0-9]/g, "").slice(0, 7)}` } });
    await attachMedia(tx, actor, listing.id, input);
    const status = input.submit ? await submitForReview(tx, listing.id) : listing.status;
    await audit({ actorId: actor.id, action: "listing.created", entityType: "Listing", entityId: listing.id, metadata: { status } }, tx);
    return { id: listing.id, slug: listing.slug, status };
  });
}

async function ownListing(actor: Actor, id: string, tx: Tx = db) {
  const listing = await tx.listing.findFirst({ where: { id, sellerId: actor.id, status: { not: "REMOVED" } }, include: { media: { orderBy: { position: "asc" } } } });
  if (!listing) throw notFound("Listing");
  return listing;
}

export async function getOwnListing(actor: Actor, id: string) {
  assertCan(actor, "seller:portal");
  return ownListing(actor, id);
}

export async function updateListing(actor: Actor, id: string, input: ListingInput) {
  assertCan(actor, "seller:sell");
  const data = await prepare(actor, input);
  return db.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT 1 FROM "Listing" WHERE "id" = ${id} FOR UPDATE`;
    const before = await ownListing(actor, id, tx);
    if (!EDITABLE.includes(before.status)) throw conflict("This item is reserved or sold, so it cannot be edited.");
    await attachMedia(tx, actor, id, input);
    const media = await tx.mediaAsset.findMany({ where: { listingId: id }, orderBy: { position: "asc" } });
    await tx.listing.update({ where: { id }, data });
    let status = before.status;
    const changed = needsReview({ ...before, mediaDetails: detailsOf(before.media) }, { ...data, mediaDetails: detailsOf(media) });
    if (["ACTIVE", "PENDING_REVIEW", "PAUSED", "EXPIRED"].includes(status)) {
      // Listings from before the five-photo rule can still change their price.
      const problem = photoProblem(media.filter((m) => m.kind === "IMAGE"));
      if (problem && changed) throw invalid("Your photos need a little more.", { mediaIds: problem });
      // Resuming and renewing skip review, so edited content must first go back to being a draft.
      if (changed && (status === "PAUSED" || status === "EXPIRED")) { status = "DRAFT"; await tx.listing.update({ where: { id }, data: { status } }); }
      else if (changed) status = await submitForReview(tx, id);
    }
    await audit({ actorId: actor.id, action: "listing.updated", entityType: "Listing", entityId: id, metadata: { status, priceFrom: before.priceMinor, priceTo: data.priceMinor } }, tx);
    return { id, slug: before.slug, status };
  });
}

export async function actOnListing(actor: Actor, id: string, action: ListingAction) {
  assertCan(actor, "seller:sell");
  if (action === "submit") assertVerified(actor);
  const commerce = await getSetting("commerce");
  return db.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT 1 FROM "Listing" WHERE "id" = ${id} FOR UPDATE`;
    const listing = await ownListing(actor, id, tx);
    if (!canTransition(listing.status, action)) throw conflict("This listing changed since you opened it. Reload the page.");
    const expiresAt = new Date(Date.now() + commerce.listingLifetimeDays * 86_400_000);
    let status: ListingStatus;
    if (action === "submit") status = await submitForReview(tx, id);
    else {
      const next: Record<Exclude<ListingAction, "submit">, Prisma.ListingUpdateInput & { status: ListingStatus }> = {
        pause: { status: "PAUSED" }, "mark-sold": { status: "SOLD" }, remove: { status: "REMOVED" },
        resume: { status: "ACTIVE", ...(listing.expiresAt && listing.expiresAt < new Date() && { expiresAt }) },
        renew: { status: "ACTIVE", publishedAt: new Date(), expiresAt },
      };
      if ((action === "resume" || action === "renew") && listing.quantity < 1) throw conflict("Set the quantity to at least 1 before you list this again.");
      status = next[action].status;
      await tx.listing.update({ where: { id }, data: next[action] });
      if (action === "remove") await tx.purchaseRequest.updateMany({ where: { listingId: id, status: "PENDING" }, data: { status: "DECLINED", responseNote: "The listing was removed.", respondedAt: new Date() } });
    }
    await audit({ actorId: actor.id, action: `listing.${action}`, entityType: "Listing", entityId: id }, tx);
    return { id, status };
  });
}

export async function listOwnListings(actor: Actor, filter: PageInput & { status?: ListingStatus }) {
  assertCan(actor, "seller:portal");
  const where: Prisma.ListingWhereInput = { sellerId: actor.id, status: filter.status ?? { not: "REMOVED" } };
  const [items, total, groups] = await Promise.all([
    db.listing.findMany({ where, orderBy: { updatedAt: "desc" }, ...window(filter), select: { ...cardSelect, quantity: true, viewCount: true, rejectionReason: true, updatedAt: true, _count: { select: { wishlistedBy: true, conversations: true } } } }),
    db.listing.count({ where }),
    db.listing.groupBy({ by: ["status"], where: { sellerId: actor.id, status: { not: "REMOVED" } }, _count: true }),
  ]);
  return { ...paged(items, total, filter), counts: Object.fromEntries(groups.map((g) => [g.status, g._count])) as Partial<Record<ListingStatus, number>> };
}

// ── Moderation ──────────────────────────────────────────────────────

export async function listForModeration(actor: Actor, filter: PageInput & { status?: ListingStatus; q?: string }) {
  assertCan(actor, "admin:moderate");
  const where: Prisma.ListingWhereInput = {
    ...(filter.status && { status: filter.status }),
    ...(filter.q && { OR: [{ title: { contains: filter.q, mode: "insensitive" } }, { id: filter.q }, { seller: { email: { equals: filter.q, mode: "insensitive" } } }] }),
  };
  const [items, total] = await Promise.all([
    db.listing.findMany({
      where, orderBy: filter.status === "PENDING_REVIEW" ? { submittedAt: "asc" } : { updatedAt: "desc" }, ...window(filter),
      include: {
        media: { orderBy: { position: "asc" }, where: { OR: [{ view: null }, { view: { not: "SPIN" } }] } }, category: { select: { name: true } },
        seller: { select: { id: true, name: true, createdAt: true, sellerProfile: { select: { displayName: true } } } },
        moderation: { orderBy: { createdAt: "desc" }, take: 3 },
      },
    }),
    db.listing.count({ where }),
  ]);
  return paged(items, total, filter);
}

export async function moderateListing(actor: Actor, id: string, input: z.output<typeof moderationSchema>) {
  assertCan(actor, "admin:moderate");
  const commerce = await getSetting("commerce");
  const listing = await db.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT 1 FROM "Listing" WHERE "id" = ${id} FOR UPDATE`;
    const listing = await tx.listing.findUnique({ where: { id } });
    if (!listing) throw notFound("Listing");
    if (listing.sellerId === actor.id) throw conflict("Another moderator must review your own listing.");
    const allowed: Record<typeof input.decision, ListingStatus[]> = {
      APPROVED: ["PENDING_REVIEW"], REJECTED: ["PENDING_REVIEW"], REMOVED: ["PENDING_REVIEW", "ACTIVE", "PAUSED", "EXPIRED", "REJECTED"], RESTORED: ["REMOVED"],
    };
    if (!allowed[input.decision].includes(listing.status)) throw conflict("This listing was already handled. Reload the page.");
    const now = new Date();
    const live = { status: "ACTIVE" as const, publishedAt: now, rejectionReason: null, expiresAt: new Date(now.getTime() + commerce.listingLifetimeDays * 86_400_000) };
    await tx.listing.update({
      where: { id },
      data: input.decision === "APPROVED" ? live : input.decision === "RESTORED" ? { status: "PENDING_REVIEW", rejectionReason: null } : { status: input.decision, rejectionReason: input.reason },
    });
    await tx.moderationAction.create({ data: { listingId: id, moderatorId: actor.id, decision: input.decision, reason: input.reason } });
    await audit({ actorId: actor.id, action: `listing.moderated.${input.decision.toLowerCase()}`, entityType: "Listing", entityId: id, metadata: { reason: input.reason } }, tx);
    return listing;
  });
  const copy = {
    APPROVED: ["Your listing is live", `“${listing.title}” was approved and buyers can see it.`],
    REJECTED: ["Your listing needs changes", `“${listing.title}” was not approved: ${input.reason}. Edit it and publish again.`],
    REMOVED: ["Your listing was removed", `“${listing.title}” was removed: ${input.reason}. You can file a complaint if you disagree.`],
    RESTORED: ["Your listing is being reviewed again", `“${listing.title}” is back in review.`],
  }[input.decision] as [string, string];
  await notify({ userId: listing.sellerId, type: "listing", title: copy[0], body: copy[1], href: "/seller/listings", channel: "orders" });
  return { id, decision: input.decision };
}

/** Cron: takes listings past their lifetime off the market. */
export const expireListings = async () =>
  (await db.listing.updateMany({ where: { status: "ACTIVE", expiresAt: { lt: new Date() } }, data: { status: "EXPIRED" } })).count;

export const getSitemapListings = () =>
  db.listing.findMany({ where: { status: "ACTIVE" }, orderBy: { publishedAt: "desc" }, take: 5000, select: { slug: true, updatedAt: true } });
