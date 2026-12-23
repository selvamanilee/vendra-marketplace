import "server-only";
import { db } from "./db";
import { AppError } from "./errors";
import { sha256 } from "./crypto";

export type RateRule = { name: string; limit: number; windowSec: number };

/** Fixed-window counter in Postgres: atomic, and shared by every serverless instance. */
export async function consume(rule: RateRule, subject: string): Promise<void> {
  const key = `${rule.name}:${sha256(subject).slice(0, 32)}`;
  const [row] = await db.$queryRaw<{ count: number; wait: number }[]>`
    INSERT INTO "RateLimit" AS r ("key", "count", "resetAt")
    VALUES (${key}, 1, (now() AT TIME ZONE 'utc') + make_interval(secs => ${rule.windowSec}))
    ON CONFLICT ("key") DO UPDATE SET
      "count" = CASE WHEN r."resetAt" <= (now() AT TIME ZONE 'utc') THEN 1 ELSE r."count" + 1 END,
      "resetAt" = CASE WHEN r."resetAt" <= (now() AT TIME ZONE 'utc') THEN excluded."resetAt" ELSE r."resetAt" END
    RETURNING "count", ceil(extract(epoch FROM "resetAt" - (now() AT TIME ZONE 'utc')))::int AS wait`;
  if (row && row.count > rule.limit) {
    const wait = Math.max(1, row.wait);
    const human = wait > 90 ? `${Math.ceil(wait / 60)} minutes` : `${wait} seconds`;
    throw new AppError("RATE_LIMITED", `Too many attempts. Try again in ${human}.`, undefined, wait);
  }
}
