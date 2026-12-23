import { randomUUID } from "node:crypto";
import sharp from "sharp";
import { db } from "@/lib/db";
import type { PaymentProvider, Role } from "@/generated/prisma/enums";
import type { Actor } from "@/modules/identity/domain";
import { seedReferenceData } from "../../prisma/reference-data";

export async function resetDatabase() {
  const tables = await db.$queryRaw<{ t: string }[]>`SELECT tablename AS t FROM pg_tables WHERE schemaname = 'public' AND tablename <> '_prisma_migrations'`;
  await db.$executeRawUnsafe(`TRUNCATE ${tables.map((x) => `"${x.t}"`).join(",")} CASCADE`);
  await seedReferenceData(db);
}

export async function makeUser(name: string, roles: Role[], over: { verified?: boolean } = {}): Promise<Actor> {
  const u = await db.user.create({ data: { name, email: `${name.toLowerCase().replace(/\W+/g, ".")}.${randomUUID().slice(0, 6)}@example.com`, phone: "9876543210", roles, emailVerifiedAt: over.verified === false ? null : new Date() } });
  if (roles.includes("SELLER")) await db.sellerProfile.create({ data: { userId: u.id, slug: `shop-${u.id}`, displayName: `${name} shop`, city: "Pune", state: "Maharashtra" } });
  return { id: u.id, name: u.name, email: u.email, image: null, phone: u.phone, emailVerified: over.verified !== false, roles };
}

export const activatePayout = (sellerId: string, provider: PaymentProvider = "RAZORPAY") =>
  db.sellerPayoutAccount.create({ data: { sellerId, provider, status: "ACTIVE", providerAccountId: provider === "RAZORPAY" ? "acc_seller1" : "vendor_1", contactEmail: "a@example.com" } });

export async function makeListing(sellerId: string, over: Record<string, unknown> = {}) {
  const category = await db.category.findUniqueOrThrow({ where: { slug: "furniture" } });
  return db.listing.create({
    data: { slug: `item-${randomUUID().slice(0, 8)}`, sellerId, categoryId: category.id, title: "Teak wood dining table", description: "Seats six people, barely used, no scratches.", priceMinor: 1_250_000, condition: "GOOD", city: "Pune", state: "Maharashtra", status: "ACTIVE", publishedAt: new Date(), allowOnline: true, ...over } as never,
  });
}

export async function photo(type: "jpeg" | "png" = "jpeg", size = 640) {
  const data = await sharp({ create: { width: size, height: size, channels: 3, background: "#4a7" } }).withExif({ IFD3: { GPSLatitude: "18/1 31/1 0/1" } })[type]().toBuffer();
  return new File([new Uint8Array(data)], `x.${type}`, { type: `image/${type}` });
}
