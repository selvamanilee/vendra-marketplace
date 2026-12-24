/**
 * Fills a trial site with clearly marked sample listings, or takes them away again.
 * Usage: tsx prisma/sample-listings.ts add|remove. Both are safe to repeat.
 */
import { findCity } from "@/config/locations";
import { CATEGORIES } from "./reference-data";
import { creditLine, frameUrl, PHOTO_PRODUCTS, photoUrl } from "./photo-products";
import { SAMPLE_PRODUCTS } from "./sample-products";
import { prisma } from "./seed-client";

const CITIES = ["Mumbai", "Bengaluru", "Delhi", "Chennai", "Hyderabad", "Pune", "Kolkata", "Ahmedabad", "Kochi", "Jaipur", "Coimbatore", "Lucknow", "Indore"];
const CONDITIONS = ["LIKE_NEW", "GOOD", "GOOD", "NEW", "FAIR"] as const;
const sellerId = (parent: string) => `samplesell${parent}`;
const sellerIds = CATEGORIES.map((c) => sellerId(c.slug));
const mode = process.argv[2];

if (mode === "add") {
  const categories = new Map((await prisma.category.findMany({ select: { id: true, slug: true } })).map((c) => [c.slug, c.id]));
  // No password and no confirmed address: nobody can sign in as a sample seller, and no email is ever sent to one.
  await prisma.user.createMany({ skipDuplicates: true, data: CATEGORIES.map((c) => ({ id: sellerId(c.slug), name: `Sample seller, ${c.name}`, email: `${c.slug}@samples.invalid`, roles: ["SELLER" as const] })) });
  await prisma.sellerProfile.createMany({ skipDuplicates: true, data: CATEGORIES.map((c, i) => ({
    userId: sellerId(c.slug), slug: `sample-${c.slug}`, displayName: `Sample seller, ${c.name}`, about: "This is not a real seller. These listings show how the site looks when it is in use.", city: CITIES[i]!, state: findCity(CITIES[i]!)!.state,
  })) });

  const now = Date.now();
  // Categories take turns, so the newest listings on the home page are a mix.
  const turn = new Map<string, number>();
  const rows = SAMPLE_PRODUCTS.map((p, i) => {
    const n = turn.get(p.parent) ?? 0;
    turn.set(p.parent, n + 1);
    const at = new Date(now - (((n * 17) % 53) * 12 + CATEGORIES.findIndex((c) => c.slug === p.parent)) * 3_600_000);
    const city = CITIES[(i * 5 + n) % CITIES.length]!;
    return { listing: {
      id: p.id, slug: p.id, sellerId: sellerId(p.parent), categoryId: categories.get(p.category)!, title: p.title, priceMinor: p.rupees * 100, condition: CONDITIONS[n % CONDITIONS.length]!, city, state: findCity(city)!.state,
      description: "This is a sample listing and the item is not for sale. It shows how a listing looks on this site. A real listing describes the item's age, its condition, any faults, and what comes with it.",
      attributes: p.attributes, status: "ACTIVE" as const, submittedAt: at, publishedAt: at, createdAt: at, expiresAt: new Date(now + 365 * 86_400_000),
    }, media: {
      id: `${p.id}-photo`, ownerId: sellerId(p.parent), listingId: p.id, kind: "IMAGE" as const, url: `/samples/${p.art}-${(n % 3) + 1}.webp`, storageKey: `samples/${p.id}`, contentType: "image/webp", sizeBytes: 0, width: 800, height: 1000,
    } };
  });
  // These come first in their category and on the home page, because they show the photo tools.
  const photoRows = PHOTO_PRODUCTS.map((p, i) => {
    const [at, city, owner] = [new Date(now - i * 60_000), CITIES[(i * 3) % CITIES.length]!, sellerId(p.parent)];
    const base = { ownerId: owner, listingId: p.id, kind: "IMAGE" as const, contentType: "image/webp", sizeBytes: 0, credit: creditLine(p.credit) };
    return { listing: {
      id: p.id, slug: p.id, sellerId: owner, categoryId: categories.get(p.category)!, title: p.title, priceMinor: p.rupees * 100, condition: p.photos.some((x) => x.marks.length) ? "FAIR" as const : "GOOD" as const, city, state: findCity(city)!.state,
      description: `This is a sample listing and the item is not for sale. It shows how a listing looks with photos of every side${p.spin.length ? ", a 360° view" : ""}${p.photos.some((x) => x.marks.length) ? " and marked damage" : ""}. The photos come from ${p.credit.source}, which allows them to be reused.`,
      attributes: p.attributes, status: "ACTIVE" as const, submittedAt: at, publishedAt: at, createdAt: at, expiresAt: new Date(now + 365 * 86_400_000),
    }, media: [
      ...p.photos.map((x, n) => ({ ...base, id: `${p.id}-${n}`, url: photoUrl(p, n), storageKey: `samples/${p.id}-${n}`, position: n, view: x.view, marks: x.marks, width: x.width, height: x.height, credit: creditLine(x.credit ?? p.credit) })),
      ...p.spin.map((_, n) => ({ ...base, id: `${p.id}-turn-${n}`, url: frameUrl(p, n), storageKey: `samples/${p.id}-turn-${n}`, position: p.photos.length + n, view: "SPIN" as const })),
    ] };
  });
  const [, listings] = await prisma.$transaction([
    // Written again each time, so that changed photos and marks reach listings that already exist.
    prisma.mediaAsset.deleteMany({ where: { id: { startsWith: "sample-photo-" }, ownerId: { in: sellerIds } } }),
    prisma.listing.createMany({ skipDuplicates: true, data: [...rows, ...photoRows].map((r) => r.listing) }),
    prisma.mediaAsset.createMany({ skipDuplicates: true, data: [...rows.map((r) => r.media), ...photoRows.flatMap((r) => r.media)] }),
  ]);
  console.log(`Sample listings: ${listings.count} added, ${await prisma.listing.count({ where: { sellerId: { in: sellerIds }, status: "ACTIVE" } })} active.`);
} else if (mode === "remove") {
  const samples = { sellerId: { in: sellerIds } };
  // Anything a visitor has written to or ordered keeps its record and is only taken off the site.
  const unused = { ...samples, orders: { none: {} }, conversations: { none: {} }, purchaseRequests: { none: {} } };
  await prisma.mediaAsset.deleteMany({ where: { listing: unused } });
  const gone = await prisma.listing.deleteMany({ where: unused });
  const hidden = await prisma.listing.updateMany({ where: samples, data: { status: "REMOVED" } });
  await prisma.user.deleteMany({ where: { id: { in: sellerIds }, listings: { none: {} } } });
  console.log(`Sample listings: ${gone.count} deleted, ${hidden.count} hidden.`);
} else throw new Error("Say add or remove.");
await prisma.$disconnect();
