/** Fills a development database with members, listings and orders. Refuses to touch anything that looks like production. */
import { randomUUID } from "node:crypto";
import sharp from "sharp";
import { findCity } from "@/config/locations";
import { store } from "@/integrations/storage";
import { hashPassword } from "@/lib/crypto";
import type { ItemCondition } from "../src/generated/prisma/enums";
import { drawing, type ArtName } from "./demo-art";
import { seedReferenceData } from "./reference-data";
import { prisma } from "./seed-client";

const host = new URL(process.env.DATABASE_URL!).hostname;
if (process.env.VERCEL || !["localhost", "127.0.0.1", "postgres", "db"].includes(host)) throw new Error(`Demo data is for local databases only, not ${host}.`);
const password = process.env.DEMO_PASSWORD || "marigold-lane-42";

await seedReferenceData(prisma);
if (await prisma.user.count({ where: { email: "asha@demo.test" } })) { console.log("Demo data is already there."); process.exit(0); }
const passwordHash = await hashPassword(password);
const policies = await prisma.policyDocument.findMany({ where: { status: "PUBLISHED", requiresConsent: true } });

type Person = { name: string; email: string; roles: ("BUYER" | "SELLER" | "MODERATOR" | "ADMIN")[]; seller?: { city: string; about: string; business?: boolean } };
const people: Person[] = [
  { name: "Asha Menon", email: "asha@demo.test", roles: ["BUYER"] },
  { name: "Ravi Kulkarni", email: "ravi@demo.test", roles: ["BUYER", "SELLER"], seller: { city: "Pune", about: "I repair and resell old cameras and guitars." } },
  { name: "Neha Sharma", email: "neha@demo.test", roles: ["BUYER", "SELLER"], seller: { city: "Bengaluru", about: "Moving to a smaller flat, so a lot has to go." } },
  { name: "Farhan Ali", email: "farhan@demo.test", roles: ["SELLER"], seller: { city: "Hyderabad", about: "Refurbished phones and laptops with a printed bill.", business: true } },
  { name: "Meera Iyer", email: "moderator@demo.test", roles: ["BUYER", "MODERATOR"] },
  { name: "Admin", email: "admin@demo.test", roles: ["BUYER", "ADMIN"] },
];
const users: Record<string, string> = {};
for (const p of people) {
  const u = await prisma.user.create({ data: {
    name: p.name, email: p.email, phone: "9876543210", roles: p.roles, passwordHash, emailVerifiedAt: new Date(),
    consents: { create: policies.map((d) => ({ kind: "POLICY" as const, policyId: d.id, granted: true, source: "demo" })) },
    ...(p.seller && { sellerProfile: { create: {
      slug: p.name.toLowerCase().replaceAll(" ", "-"), displayName: p.seller.business ? "Charminar Gadgets" : p.name, about: p.seller.about, city: p.seller.city, state: findCity(p.seller.city)!.state,
      ...(p.seller.business && { type: "BUSINESS" as const, legalName: "Charminar Gadgets (demo)", businessAddress: "12 Abids Road, Hyderabad 500001", supportEmail: "support@demo.test" }),
    } } }),
  } });
  users[p.email.split("@")[0]!] = u.id;
}

type Item = [seller: string, category: string, title: string, rupees: number, condition: ItemCondition, city: string, area: string, art: ArtName, from: string, to: string, attributes: Record<string, string | number>, description: string, days: number];
const items: Item[] = [
  ["ravi", "instruments", "Yamaha F310 acoustic guitar with bag", 6800, "GOOD", "Pune", "Kothrud", "guitar", "#e8d9c3", "#cdb898", {}, "Bought in 2021 and played every week. New strings last month. One small dent near the bridge that does not change the sound. Padded bag included.", 1],
  ["neha", "furniture", "Three-seater fabric sofa, green", 14500, "GOOD", "Bengaluru", "Indiranagar", "sofa", "#f0e2cf", "#d8c4a8", { material: "Fabric" }, "Comfortable three-seater, 190 cm wide. Covers come off for washing. Ground floor pickup, and I can help load it.", 0],
  ["farhan", "smartphones", "Samsung Galaxy S23, 256 GB, with bill", 34900, "LIKE_NEW", "Hyderabad", "Abids", "phone", "#d5e4ec", "#b4ccd9", { brand: "Samsung", storage: "256 GB", model: "Galaxy S23" }, "Checked on 32 points, battery health 94%. Comes with charger, cable and a printed bill. Seven-day replacement if anything is wrong.", 2],
  ["ravi", "cameras", "Canon EOS 80D with 18-55 mm lens", 38500, "GOOD", "Pune", "Deccan", "camera", "#dfe6df", "#bccabd", { brand: "Canon" }, "Around 22,000 shutter count. Sensor cleaned in October. Includes two batteries, strap and a 64 GB card.", 3],
  ["neha", "bicycles", "Hybrid bicycle, medium frame, 21 gears", 9200, "GOOD", "Bengaluru", "HSR Layout", "bicycle", "#dcebe2", "#b8d2c3", { frame: "Medium" }, "Used for two years of weekend rides. New brake pads and chain. Suits riders between 165 and 178 cm.", 4],
  ["farhan", "laptops", "Dell Latitude 7420, 16 GB, 512 GB SSD", 41500, "LIKE_NEW", "Hyderabad", "Abids", "laptop", "#e3e1ee", "#c4c0d9", { brand: "Dell", ram: 16, storageGb: 512 }, "Office laptop, fully tested. 14-inch full HD screen, battery lasts about six hours. Printed bill and 30-day checking warranty from our shop.", 1],
  ["neha", "decor", "Ceramic table lamp with cream shade", 1450, "LIKE_NEW", "Bengaluru", "Indiranagar", "lamp", "#efe3ee", "#d6c2d5", {}, "Blue ceramic base, 52 cm tall. Takes a normal B22 bulb, which I will include.", 6],
  ["ravi", "scooters", "Honda Activa 6G, 2021, single owner", 58000, "GOOD", "Pune", "Baner", "scooter", "#dbe5ec", "#b9c9d4", { year: 2021, km: 18400, fuel: "Petrol" }, "Single owner, serviced on time at the Honda centre. Insurance valid until August. RC and both keys in hand. Test ride welcome.", 5],
  ["neha", "garden", "Rubber plant in terracotta pot", 650, "NEW", "Bengaluru", "Indiranagar", "plant", "#f3e7cf", "#dccaa4", {}, "About 90 cm tall and healthy. Likes bright shade and water once a week. I have three of these.", 2],
  ["ravi", "books", "UPSC preparation books, set of eleven", 2200, "GOOD", "Pune", "Sadashiv Peth", "books", "#f2dcd4", "#dcbcb0", { language: "English" }, "Laxmikanth, Spectrum, NCERT set and more. Some pencil notes that can be erased. Selling as a set only.", 8],
  ["farhan", "wearables", "Apple Watch SE, 44 mm, midnight", 15900, "LIKE_NEW", "Hyderabad", "Abids", "watch", "#dfe3e6", "#bfc7cc", {}, "Second generation, GPS model. Battery health 97%. Original strap, charger and box included.", 7],
  ["neha", "shoes", "Running shoes, UK 8, worn twice", 2600, "LIKE_NEW", "Bengaluru", "Koramangala", "shoes", "#d9ebee", "#b3d1d7", { size: 8 }, "Bought the wrong size online and wore them twice indoors. Soles are clean. Box available.", 3],
  ["ravi", "audio", "Over-ear headphones, noise cancelling", 7400, "GOOD", "Mumbai", "Dadar", "headphones", "#efe1d8", "#d6beaf", {}, "Around 28 hours on one charge. Ear pads replaced last year. Carry case, cable and flight adapter included.", 9],
  ["neha", "furniture", "Teak dining chairs, set of four", 11800, "FAIR", "Mysuru", "Gokulam", "chair", "#e2ead7", "#c3cfb1", { material: "Solid wood" }, "Solid teak from the nineties. Strong joints, but the polish is worn on two seats. Price is for all four.", 11],
  ["ravi", "cricket", "English willow cricket bat, size SH", 5200, "GOOD", "Pune", "Kothrud", "bat", "#d8e8d6", "#b2cdaf", {}, "Two seasons old, oiled and knocked in. Toe guard fitted. Leather ball thrown in for free.", 10],
  ["neha", "appliances", "Steel electric kettle, 1.7 litre", 750, "GOOD", "Bengaluru", "HSR Layout", "kettle", "#f1e6d6", "#d9c7ab", { brand: "Prestige" }, "Boils in four minutes and switches itself off. Descaled last week. Cable is one metre long.", 12],
];
const listingIds: string[] = [];
const picture = async (owner: string, name: ArtName, from: string, to: string, zoom: number) => {
  const { data, info } = await sharp(Buffer.from(drawing(name, from, to, zoom))).webp({ quality: 88 }).toBuffer({ resolveWithObject: true });
  const { url, key } = await store(`images/${owner}/${randomUUID()}.webp`, data, "image/webp");
  return { ownerId: owner, kind: "IMAGE" as const, url, storageKey: key, contentType: "image/webp", sizeBytes: data.length, width: info.width, height: info.height };
};
for (const [seller, category, title, rupees, condition, city, locality, art, from, to, attributes, description, days] of items) {
  const owner = users[seller]!;
  const at = new Date(Date.now() - days * 86_400_000 - 3 * 3600_000);
  const views = 14 + ((rupees / 50) % 90 | 0);
  const listing = await prisma.listing.create({ data: {
    slug: `${title.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "")}-demo`, sellerId: owner, categoryId: (await prisma.category.findUniqueOrThrow({ where: { slug: category } })).id,
    title, description, priceMinor: rupees * 100, condition, city, state: findCity(city)!.state, locality, attributes, quantity: category === "garden" ? 3 : 1, status: "ACTIVE", viewCount: views,
    submittedAt: at, publishedAt: at, createdAt: at, expiresAt: new Date(at.getTime() + 60 * 86_400_000),
    media: { create: [{ ...(await picture(owner, art, from, to, 1)), position: 0 }, { ...(await picture(owner, art, to, from, 1.45)), position: 1 }] },
    dailyStats: { create: Array.from({ length: Math.min(days + 1, 14) }, (_, i) => ({ date: new Date(new Date(Date.now() - i * 86_400_000).toISOString().slice(0, 10)), views: 2 + ((rupees / 100 + i * 7) % 11 | 0) })) },
  } });
  listingIds.push(listing.id);
}
// One listing waits in the review queue, flagged for contact details.
await prisma.listing.create({ data: {
  slug: "gaming-headset-with-mic-demo", sellerId: users.neha!, categoryId: (await prisma.category.findUniqueOrThrow({ where: { slug: "gaming" } })).id, title: "Gaming headset with mic", priceMinor: 180000, condition: "GOOD", city: "Bengaluru", state: "Karnataka",
  description: "Works on PC and PlayStation. Call me on 98765 43210 for details.", status: "PENDING_REVIEW", submittedAt: new Date(), moderationFlags: ["contact-details"], media: { create: await picture(users.neha!, "headphones", "#dfe3f0", "#bcc4de", 1) },
} });
// Sales history, a finished order with a review, and one offer waiting for an answer.
for (const [i, daysAgo] of [2, 5, 9, 14, 21, 34].entries()) {
  const item = items[(i * 3 + 2) % items.length]!;
  const [at, price] = [new Date(Date.now() - daysAgo * 86_400_000), item[3] * 100];
  const sellerId = users[item[0]]!;
  const order = await prisma.order.create({ data: {
    number: `VN-DEMO${1000 + i}`, listingId: listingIds[(i * 3 + 2) % items.length]!, buyerId: users.asha!, sellerId, itemTitle: item[2], unitPriceMinor: price, quantity: 1, totalMinor: price, paymentMethod: "DIRECT", fulfilment: "MEETUP",
    itemImageUrl: (await prisma.mediaAsset.findFirstOrThrow({ where: { listingId: listingIds[(i * 3 + 2) % items.length]!, position: 0 } })).url,
    status: i === 0 ? "CONFIRMED" : "COMPLETED", paymentStatus: i === 0 ? "UNPAID" : "PAID", confirmedAt: at, createdAt: at, ...(i > 0 && { dispatchedAt: at, completedAt: at }),
    events: { create: ["created", "confirmed", ...(i > 0 ? ["dispatched", "completed"] : [])].map((type, n) => ({ type, createdAt: new Date(at.getTime() + n * 3600_000) })) },
  } });
  if (i > 1) await prisma.review.create({ data: { orderId: order.id, authorId: users.asha!, subjectId: sellerId, ofSeller: true, rating: i === 3 ? 4 : 5, comment: ["Exactly as described, and on time.", "Good item. Handover was half an hour late.", "Honest about the scratches. Would buy again."][i % 3], createdAt: at } });
}
for (const id of [users.ravi!, users.neha!, users.farhan!]) {
  const r = await prisma.review.aggregate({ where: { subjectId: id, ofSeller: true }, _sum: { rating: true }, _count: true });
  await prisma.sellerProfile.update({ where: { userId: id }, data: { ratingSum: r._sum.rating ?? 0, ratingCount: r._count } });
}
await prisma.purchaseRequest.create({ data: { listingId: listingIds[0]!, buyerId: users.asha!, sellerId: users.ravi!, offerMinor: 600000, paymentMethod: "DIRECT", fulfilment: "MEETUP", note: "Can I come and try it on Saturday morning?", expiresAt: new Date(Date.now() + 40 * 3600_000) } });
await prisma.conversation.create({ data: { listingId: listingIds[1]!, buyerId: users.asha!, sellerId: users.neha!, messages: { create: [{ senderId: users.asha!, body: "Hello, does it fit through a 75 cm door?", createdAt: new Date(Date.now() - 7200_000) }, { senderId: users.neha!, body: "Yes, the legs come off. It is 72 cm deep without them.", createdAt: new Date(Date.now() - 3600_000) }] }, lastMessageAt: new Date(Date.now() - 3600_000) } });
console.log(`Demo data ready. Sign in as ${people.map((p) => p.email).join(", ")} with the password “${password}”.`);
await prisma.$disconnect();
