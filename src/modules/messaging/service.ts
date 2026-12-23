import "server-only";
import { db, type Tx } from "@/lib/db";
import { conflict, notFound } from "@/lib/errors";
import { assertCan, assertVerified, type Actor } from "@/modules/identity/domain";
import { notify } from "@/modules/notifications/service";
import { assertNotBlocked } from "./blocks";

async function member(actor: Actor, id: string) {
  const c = await db.conversation.findFirst({ where: { id, OR: [{ buyerId: actor.id }, { sellerId: actor.id }] }, include: { listing: { select: { title: true } } } });
  if (!c) throw notFound("Conversation");
  const side = c.buyerId === actor.id ? ("buyer" as const) : ("seller" as const);
  return { ...c, side, otherId: side === "buyer" ? c.sellerId : c.buyerId };
}

async function append(tx: Tx, conversationId: string, senderId: string, side: "buyer" | "seller", body: string) {
  const message = await tx.message.create({ data: { conversationId, senderId, body } });
  await tx.conversation.update({ where: { id: conversationId }, data: { lastMessageAt: message.createdAt, [side === "buyer" ? "buyerReadAt" : "sellerReadAt"]: message.createdAt } });
  return message;
}

async function announce(actor: Actor, recipientId: string, recipientSide: "buyer" | "seller", conversationId: string, title: string, body: string) {
  // One email per quiet spell, not one per message.
  const recent = await db.notification.count({ where: { userId: recipientId, type: "message", href: { endsWith: conversationId }, createdAt: { gt: new Date(Date.now() - 30 * 60_000) } } });
  await notify({
    userId: recipientId, type: "message", channel: "messages", email: recent === 0, title: `${actor.name} sent a message about “${title}”`,
    body: body.length > 140 ? `${body.slice(0, 140)}…` : body, href: `/${recipientSide}/messages/${conversationId}`,
  });
}

/** A buyer opens (or continues) the one conversation they have about a listing. */
export async function startConversation(actor: Actor, listingId: string, body: string) {
  assertCan(actor, "buyer:purchase");
  assertVerified(actor);
  const listing = await db.listing.findFirst({ where: { id: listingId, status: { in: ["ACTIVE", "RESERVED"] }, seller: { status: "ACTIVE" } } });
  if (!listing) throw notFound("Listing");
  if (listing.sellerId === actor.id) throw conflict("This is your own listing.");
  await assertNotBlocked(actor.id, listing.sellerId);
  const conversation = await db.$transaction(async (tx) => {
    const c = await tx.conversation.upsert({ where: { listingId_buyerId: { listingId, buyerId: actor.id } }, create: { listingId, buyerId: actor.id, sellerId: listing.sellerId }, update: {} });
    await append(tx, c.id, actor.id, "buyer", body);
    return c;
  });
  await announce(actor, listing.sellerId, "seller", conversation.id, listing.title, body);
  return { conversationId: conversation.id };
}

export async function sendMessage(actor: Actor, conversationId: string, body: string) {
  const c = await member(actor, conversationId);
  assertVerified(actor);
  await assertNotBlocked(actor.id, c.otherId);
  const message = await db.$transaction((tx) => append(tx, conversationId, actor.id, c.side, body));
  await announce(actor, c.otherId, c.side === "buyer" ? "seller" : "buyer", conversationId, c.listing.title, body);
  return { id: message.id, body: message.body, createdAt: message.createdAt, mine: true };
}

/** New messages since a point in time. Reading marks the thread as read. */
export async function readMessages(actor: Actor, conversationId: string, after?: string) {
  const c = await member(actor, conversationId);
  const rows = await db.message.findMany({ where: { conversationId, ...(after && { createdAt: { gt: new Date(after) } }) }, orderBy: { createdAt: "desc" }, take: 200 });
  if (rows.some((m) => m.senderId !== actor.id) || !after) {
    await db.conversation.update({ where: { id: conversationId }, data: { [c.side === "buyer" ? "buyerReadAt" : "sellerReadAt"]: new Date() } });
    await db.notification.updateMany({ where: { userId: actor.id, type: "message", readAt: null, href: { endsWith: conversationId } }, data: { readAt: new Date() } });
  }
  return rows.reverse().map((m) => ({ id: m.id, body: m.body, createdAt: m.createdAt, mine: m.senderId === actor.id }));
}

export async function getConversation(actor: Actor, id: string) {
  const { side, otherId } = await member(actor, id);
  const c = await db.conversation.findUniqueOrThrow({
    where: { id },
    include: {
      listing: { select: { id: true, slug: true, title: true, priceMinor: true, status: true, media: { where: { kind: "IMAGE" }, orderBy: { position: "asc" }, take: 1, select: { url: true } } } },
      buyer: { select: { id: true, name: true } }, seller: { select: { id: true, name: true, sellerProfile: { select: { displayName: true, slug: true } } } },
    },
  });
  const blockedByMe = Boolean(await db.userBlock.findUnique({ where: { blockerId_blockedId: { blockerId: actor.id, blockedId: otherId } } }));
  return { id, side, otherId, otherName: side === "buyer" ? (c.seller.sellerProfile?.displayName ?? c.seller.name) : c.buyer.name, sellerSlug: c.seller.sellerProfile?.slug ?? null, listing: c.listing, blockedByMe };
}

export async function listConversations(actor: Actor, side: "buyer" | "seller") {
  const rows = await db.conversation.findMany({
    where: side === "buyer" ? { buyerId: actor.id } : { sellerId: actor.id }, orderBy: { lastMessageAt: "desc" }, take: 100,
    include: {
      listing: { select: { title: true, media: { where: { kind: "IMAGE" }, orderBy: { position: "asc" }, take: 1, select: { url: true } } } },
      buyer: { select: { name: true } }, seller: { select: { name: true, sellerProfile: { select: { displayName: true } } } },
      messages: { orderBy: { createdAt: "desc" }, take: 1 },
    },
  });
  return rows.map((c) => {
    const last = c.messages[0];
    const readAt = side === "buyer" ? c.buyerReadAt : c.sellerReadAt;
    return {
      id: c.id, title: c.listing.title, image: c.listing.media[0]?.url ?? null, name: side === "buyer" ? (c.seller.sellerProfile?.displayName ?? c.seller.name) : c.buyer.name,
      preview: last ? `${last.senderId === actor.id ? "You: " : ""}${last.body}` : "", at: c.lastMessageAt, unread: Boolean(last && last.senderId !== actor.id && (!readAt || last.createdAt > readAt)),
    };
  });
}
