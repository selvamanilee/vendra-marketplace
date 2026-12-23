import "server-only";
import { citiesWithin } from "@/config/locations";
import { Prisma } from "@/generated/prisma/client";
import { db, type Tx } from "@/lib/db";
import type { CategoryAttribute } from "@/modules/categories/schemas";
import type { SearchInput } from "./schemas";

export const cardSelect = {
  id: true, slug: true, title: true, priceMinor: true, currency: true, negotiable: true, condition: true, city: true, locality: true,
  status: true, allowOnline: true, publishedAt: true, sellerId: true,
  media: { where: { kind: "IMAGE" }, orderBy: { position: "asc" }, take: 1, select: { url: true, width: true, height: true } },
} satisfies Prisma.ListingSelect;
export type ListingCard = Prisma.ListingGetPayload<{ select: typeof cardSelect }>;

export async function cardsByIds(ids: string[]): Promise<ListingCard[]> {
  const rows = await db.listing.findMany({ where: { id: { in: ids } }, select: cardSelect });
  const map = new Map(rows.map((r) => [r.id, r]));
  return ids.flatMap((id) => map.get(id) ?? []);
}

/** Full-text match first, trigram similarity as the typo-tolerant fallback. All values are bound parameters. */
export async function searchIds(input: SearchInput, categoryIds: string[] | null, defs: CategoryAttribute[]): Promise<{ ids: string[]; total: number }> {
  const where: Prisma.Sql[] = [Prisma.sql`l."status" = 'ACTIVE'`];
  const tsquery = Prisma.sql`websearch_to_tsquery('english', ${input.q ?? ""})`;
  if (input.q) where.push(Prisma.sql`(l."searchVector" @@ ${tsquery} OR word_similarity(${input.q}, l."title") > 0.45)`);
  if (categoryIds) where.push(Prisma.sql`l."categoryId" = ANY(${categoryIds})`);
  if (input.min !== undefined) where.push(Prisma.sql`l."priceMinor" >= ${Math.round(input.min * 100)}`);
  if (input.max !== undefined) where.push(Prisma.sql`l."priceMinor" <= ${Math.round(input.max * 100)}`);
  if (input.condition.length) where.push(Prisma.sql`l."condition"::text = ANY(${input.condition})`);
  if (input.city) where.push(Prisma.sql`l."city" = ANY(${citiesWithin(input.city, input.radius ?? 0)})`);
  if (input.negotiable) where.push(Prisma.sql`l."negotiable"`);
  if (input.online) where.push(Prisma.sql`l."allowOnline"`);
  if (input.within) where.push(Prisma.sql`l."publishedAt" >= ${new Date(Date.now() - input.within * 86_400_000)}`);
  if (input.seller) where.push(Prisma.sql`l."sellerId" = ${input.seller}`);
  for (const def of defs.filter((d) => d.filterable)) {
    if (def.type === "number") {
      for (const [suffix, op] of [["min", Prisma.sql`>=`], ["max", Prisma.sql`<=`]] as const) {
        const n = Number(input.attributes[`${def.key}.${suffix}`] || NaN);
        if (Number.isFinite(n)) where.push(Prisma.sql`jsonb_typeof(l."attributes"->${def.key}::text) = 'number' AND (l."attributes"->>${def.key}::text)::numeric ${op} ${n}`);
      }
    } else if (input.attributes[def.key]) {
      where.push(Prisma.sql`l."attributes"->>${def.key}::text = ANY(${input.attributes[def.key]!.split(",")})`);
    }
  }
  const newest = Prisma.sql`l."publishedAt" DESC NULLS LAST, l."id"`;
  const order =
    input.sort === "price-asc" ? Prisma.sql`l."priceMinor" ASC, ${newest}`
    : input.sort === "price-desc" ? Prisma.sql`l."priceMinor" DESC, ${newest}`
    : input.sort === "relevance" && input.q ? Prisma.sql`ts_rank(l."searchVector", ${tsquery}) + word_similarity(${input.q}, l."title") DESC, ${newest}`
    : newest;
  const condition = Prisma.join(where, " AND ");
  const [rows, count] = await Promise.all([
    db.$queryRaw<{ id: string }[]>`SELECT l."id" FROM "Listing" l WHERE ${condition} ORDER BY ${order} LIMIT ${input.pageSize} OFFSET ${(input.page - 1) * input.pageSize}`,
    db.$queryRaw<{ n: number }[]>`SELECT count(*)::int AS n FROM "Listing" l WHERE ${condition}`,
  ]);
  return { ids: rows.map((r) => r.id), total: count[0]?.n ?? 0 };
}

export const suggestTitles = (q: string) =>
  db.$queryRaw<{ title: string; slug: string }[]>`
    SELECT "title", "slug" FROM "Listing"
    WHERE "status" = 'ACTIVE' AND ("title" ILIKE ${`%${q.replace(/[\\%_]/g, "\\$&")}%`} OR word_similarity(${q}, "title") > 0.5)
    ORDER BY word_similarity(${q}, "title") DESC, "publishedAt" DESC LIMIT 6`;

/** Atomically takes stock. False when the listing is no longer active or has too few units. */
export async function reserveStock(tx: Tx, listingId: string, quantity: number): Promise<boolean> {
  const n = await tx.$executeRaw`
    UPDATE "Listing" SET "quantity" = "quantity" - ${quantity}, "updatedAt" = now() AT TIME ZONE 'utc',
      "status" = CASE WHEN "quantity" = ${quantity} THEN 'RESERVED'::"ListingStatus" ELSE "status" END
    WHERE "id" = ${listingId} AND "status" = 'ACTIVE' AND "quantity" >= ${quantity}`;
  return n === 1;
}

/** Returns stock after a cancellation. A reserved listing goes live again; other states are left alone. */
export async function releaseStock(tx: Tx, listingId: string, quantity: number): Promise<void> {
  await tx.$executeRaw`
    UPDATE "Listing" SET "quantity" = "quantity" + ${quantity}, "updatedAt" = now() AT TIME ZONE 'utc',
      "status" = CASE "status" WHEN 'RESERVED' THEN 'ACTIVE'::"ListingStatus" WHEN 'SOLD' THEN 'PAUSED'::"ListingStatus" ELSE "status" END
    WHERE "id" = ${listingId}`;
}

/** Marks a listing sold once nothing is left and no order is waiting to go out. */
export async function settleSold(tx: Tx, listingId: string): Promise<void> {
  await tx.$executeRaw`
    UPDATE "Listing" SET "status" = 'SOLD', "updatedAt" = now() AT TIME ZONE 'utc'
    WHERE "id" = ${listingId} AND "status" = 'RESERVED' AND "quantity" = 0
      AND NOT EXISTS (SELECT 1 FROM "Order" o WHERE o."listingId" = ${listingId} AND o."status" IN ('AWAITING_PAYMENT', 'CONFIRMED'))`;
}
