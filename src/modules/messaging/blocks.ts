import "server-only";
import { db } from "@/lib/db";
import { forbidden, invalid } from "@/lib/errors";
import type { Actor } from "@/modules/identity/domain";

export const isBlocked = async (a: string, b: string) =>
  Boolean(await db.userBlock.findFirst({ where: { OR: [{ blockerId: a, blockedId: b }, { blockerId: b, blockedId: a }] } }));

export async function assertNotBlocked(a: string, b: string) {
  if (await isBlocked(a, b)) throw forbidden("You and this person cannot contact each other.");
}

export async function setBlock(actor: Actor, userId: string, blocked: boolean) {
  if (userId === actor.id) throw invalid("You cannot block yourself.");
  const key = { blockerId: actor.id, blockedId: userId };
  if (!blocked) await db.userBlock.deleteMany({ where: key });
  else {
    // Only people you have dealt with can be blocked, which keeps user ids from being probed.
    const known = await db.conversation.findFirst({ where: { OR: [{ buyerId: actor.id, sellerId: userId }, { buyerId: userId, sellerId: actor.id }] } });
    if (!known) throw invalid("You can only block people you have talked to.");
    await db.userBlock.upsert({ where: { blockerId_blockedId: key }, create: key, update: {} });
  }
  return { blocked };
}
