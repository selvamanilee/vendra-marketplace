import "server-only";
import { db } from "@/lib/db";
import { logger } from "@/lib/logger";
import { expireListings } from "@/modules/listings/service";
import { sweepOrphans } from "@/modules/media/service";
import { autoCompleteOrders, expireOrders } from "@/modules/orders/service";
import { expireRequests } from "@/modules/requests/service";

const before = (days: number) => new Date(Date.now() - days * 86_400_000);

/** Every task is safe to repeat, and one failing does not stop the rest. */
export async function runMaintenance() {
  const tasks: Record<string, () => Promise<number>> = {
    expiredOrders: expireOrders,
    expiredRequests: expireRequests,
    completedOrders: autoCompleteOrders,
    expiredListings: expireListings,
    orphanMedia: sweepOrphans,
    rateLimits: async () => (await db.rateLimit.deleteMany({ where: { resetAt: { lt: new Date() } } })).count,
    idempotencyKeys: async () => (await db.idempotencyKey.deleteMany({ where: { createdAt: { lt: before(7) } } })).count,
    authTokens: async () => (await db.authToken.deleteMany({ where: { expiresAt: { lt: before(1) } } })).count,
    notifications: async () => (await db.notification.deleteMany({ where: { createdAt: { lt: before(180) } } })).count,
    recentlyViewed: async () => (await db.recentlyViewed.deleteMany({ where: { viewedAt: { lt: before(90) } } })).count,
  };
  const result: Record<string, number | "failed"> = {};
  for (const [name, task] of Object.entries(tasks)) {
    try {
      result[name] = await task();
    } catch (error) {
      result[name] = "failed";
      logger.error("maintenance task failed", { task: name, error });
    }
  }
  logger.info("maintenance finished", result);
  return result;
}

export async function checkDatabase(): Promise<boolean> {
  try {
    await db.$queryRaw`SELECT 1`;
    return true;
  } catch (error) {
    logger.error("health check failed", { error });
    return false;
  }
}
