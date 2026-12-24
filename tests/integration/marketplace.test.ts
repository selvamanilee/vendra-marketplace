import sharp from "sharp";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { readLocal } from "@/integrations/storage";
import { db } from "@/lib/db";
import { consume } from "@/lib/rate-limit";
import type { Actor } from "@/modules/identity/domain";
import { setUserStatus } from "@/modules/identity/service";
import { createListingSchema, searchSchema } from "@/modules/listings/schemas";
import { actOnListing, createListing, getListingPage, moderateListing, recordView, searchListings, updateListing } from "@/modules/listings/service";
import { uploadMedia } from "@/modules/media/service";
import { setBlock } from "@/modules/messaging/blocks";
import { getConversation, readMessages, sendMessage, startConversation } from "@/modules/messaging/service";
import { getUnreadCounts } from "@/modules/notifications/service";
import { actOnOrder, autoCompleteOrders, getOrder } from "@/modules/orders/service";
import { createRequest, respondToRequest, withdrawRequest } from "@/modules/requests/service";
import { setReviewHidden, writeReview } from "@/modules/reviews/service";
import { getAdminAnalytics, getBuyerSummary, getSellerAnalytics } from "@/modules/analytics/service";
import { runMaintenance } from "@/modules/maintenance/service";
import { makeListing, makeUser, photo, resetDatabase } from "../support/world";

let buyer: Actor, seller: Actor, admin: Actor;
beforeEach(async () => {
  await resetDatabase();
  [buyer, seller, admin] = [await makeUser("Asha Buyer", ["BUYER"]), await makeUser("Ravi Seller", ["SELLER"]), await makeUser("Ann Admin", ["ADMIN"])];
});
afterAll(() => db.$disconnect());

const request = { quantity: 1, paymentMethod: "DIRECT", fulfilment: "MEETUP", addressId: null, note: null } as const;
const search = (q: Record<string, string>) => searchListings(searchSchema.parse(q));
async function photos(n: number, spin = false) {
  const [file, ids] = [await photo("jpeg", 320), [] as string[]];
  for (let i = 0; i < n; i++) ids.push((await uploadMedia(seller, file, spin)).id);
  return ids;
}
async function draft(over: Record<string, unknown> = {}) {
  const [category, media] = [await db.category.findUniqueOrThrow({ where: { slug: "smartphones" } }), over.mediaIds ? [] : await photos(5)];
  return createListingSchema.parse({ title: "iPhone 13 in great shape", description: "Bought in 2022, always in a case. Battery health 88%.", categoryId: category.id, price: 32500, condition: "GOOD", city: "Pune", attributes: { brand: "Apple", storage: "128 GB", bogus: "x" }, mediaIds: media, submit: true, ...over });
}

describe("listing lifecycle", () => {
  it("goes through review before buyers can see it", async () => {
    const { id, slug, status } = await createListing(seller, await draft());
    expect(status).toBe("PENDING_REVIEW");
    await expect(getListingPage(slug, buyer)).rejects.toMatchObject({ code: "NOT_FOUND" });
    await moderateListing(admin, id, { decision: "APPROVED", reason: null });
    const page = await getListingPage(slug, buyer);
    expect(page.listing.status).toBe("ACTIVE");
    expect(page.facts).toEqual([{ label: "Brand", value: "Apple" }, { label: "Storage", value: "128 GB" }]);
    expect(page.listing.attributes).not.toHaveProperty("bogus");
    expect(await db.notification.count({ where: { userId: seller.id, type: "listing" } })).toBe(1);
  });

  it("flags risky wording, and sends edited content back to review but not a price change", async () => {
    await db.setting.create({ data: { key: "moderation", value: { mode: "FLAGGED_ONLY" } } });
    const clean = await draft();
    const { id, status } = await createListing(seller, clean);
    expect(status).toBe("ACTIVE");
    expect((await updateListing(seller, id, { ...clean, price: 3_000_000 })).status).toBe("ACTIVE");
    expect((await updateListing(seller, id, { ...clean, description: "First copy, works like the original phone does." })).status).toBe("PENDING_REVIEW");
    expect((await db.listing.findUniqueOrThrow({ where: { id } })).moderationFlags).toEqual(["keyword:first copy"]);
  });

  it.each(["PAUSED", "EXPIRED"] as const)("does not let changed content skip review while a listing is %s", async (hidden) => {
    const original = await draft();
    const { id } = await createListing(seller, original);
    await moderateListing(admin, id, { decision: "APPROVED", reason: null });
    await db.listing.update({ where: { id }, data: { status: hidden, ...(hidden === "EXPIRED" && { expiresAt: new Date(0) }) } });
    // A price change alone keeps the approval.
    expect((await updateListing(seller, id, { ...original, price: 3_000_000 })).status).toBe(hidden);
    expect((await updateListing(seller, id, { ...original, title: "Something never reviewed" })).status).toBe("DRAFT");
    await expect(actOnListing(seller, id, hidden === "PAUSED" ? "resume" : "renew")).rejects.toMatchObject({ code: "CONFLICT" });
    expect((await actOnListing(seller, id, "submit")).status).toBe("PENDING_REVIEW");
  });

  it("does not let a suspension turn an unreviewed listing into a resumable one", async () => {
    const { id } = await createListing(seller, await draft());
    const live = await makeListing(seller.id);
    await setUserStatus(admin, seller.id, { status: "SUSPENDED", reason: "Checking" });
    const status = async (x: string) => (await db.listing.findUniqueOrThrow({ where: { id: x } })).status;
    expect([await status(id), await status(live.id)]).toEqual(["DRAFT", "PAUSED"]);
  });

  it("enforces category attributes, photos and ownership", async () => {
    await expect(createListing(seller, await draft({ attributes: { brand: "Nokla" } }))).rejects.toMatchObject({ fields: { "attributes.brand": expect.any(String), "attributes.storage": expect.any(String) } });
    await expect(createListing(seller, await draft({ mediaIds: [] }))).rejects.toMatchObject({ fields: { mediaIds: expect.any(String) } });
    const other = await makeUser("Other Seller", ["SELLER"]);
    await expect(createListing(other, await draft())).rejects.toMatchObject({ fields: { mediaIds: expect.any(String) } });
    await expect(createListing(buyer, await draft())).rejects.toMatchObject({ code: "FORBIDDEN" });
    const { id } = await createListing(seller, await draft());
    await expect(actOnListing(other, id, "pause")).rejects.toMatchObject({ code: "NOT_FOUND" });
    await expect(moderateListing(seller, id, { decision: "APPROVED", reason: null })).rejects.toMatchObject({ code: "FORBIDDEN" });
  });

  it("needs five photos, and marks wherever a photo shows damage", async () => {
    const publish = async (mediaIds: string[], mediaDetails = {}) => createListing(seller, await draft({ mediaIds, mediaDetails }));
    const five = await photos(5);
    await expect(publish(five.slice(0, 4))).rejects.toMatchObject({ fields: { mediaIds: expect.stringContaining("at least 5") } });
    await expect(publish(five, { [five[4]!]: { view: "DAMAGE" } })).rejects.toMatchObject({ fields: { mediaIds: expect.stringContaining("damage") } });
    // 360° frames do not count as photos of the item, and too few of them do not turn smoothly.
    const spin = await photos(8, true);
    const asSpin = Object.fromEntries(spin.map((id) => [id, { view: "SPIN" }]));
    await expect(publish([...spin, ...five.slice(0, 4)], asSpin)).rejects.toMatchObject({ fields: { mediaIds: expect.stringContaining("You have 4") } });
    await expect(publish([...five, ...spin.slice(0, 7)], asSpin)).rejects.toMatchObject({ fields: { mediaIds: expect.stringContaining("360°") } });
    const { id, slug } = await publish([...spin, ...five], { ...asSpin, [five[0]!]: { view: "FRONT" }, [five[1]!]: { view: "DAMAGE", marks: [{ x: 0.25, y: 0.5, note: "Crack in the corner" }] } });
    await moderateListing(admin, id, { decision: "APPROVED", reason: null });
    const { media } = (await getListingPage(slug, buyer)).listing;
    expect(media.map((m) => m.view)).toEqual(["FRONT", "DAMAGE", null, null, null, ...Array(8).fill("SPIN")]);
    expect(media[1]!.marks).toEqual([{ x: 0.25, y: 0.5, note: "Crack in the corner" }]);
    expect((await searchListings(searchSchema.parse({ q: "iphone" }))).items[0]!.media[0]!.url).toBe(media[0]!.url);
  });

  it("reviews a listing again when its damage marks change", async () => {
    const mediaIds = await photos(5);
    const input = await draft({ mediaIds, mediaDetails: { [mediaIds[4]!]: { view: "DAMAGE", marks: [{ x: 0.1, y: 0.1, note: "Scratch" }] } } });
    const { id } = await createListing(seller, input);
    await moderateListing(admin, id, { decision: "APPROVED", reason: null });
    expect((await updateListing(seller, id, { ...input, price: 3_000_000 })).status).toBe("ACTIVE");
    expect((await updateListing(seller, id, { ...input, mediaDetails: {} })).status).toBe("PENDING_REVIEW");
  });

  it("writes the brand name on every photo and leaves the rest alone", async () => {
    const { url } = await uploadMedia(seller, await photo("png", 640));
    const key = url.replace("/api/v1/media/files/", "");
    const { data, info } = await sharp((await readLocal(key))!).raw().toBuffer({ resolveWithObject: true });
    const differs = (x: number, y: number) => { const i = (y * info.width + x) * info.channels; return Math.abs(data[i]! - 0x44) + Math.abs(data[i + 1]! - 0xaa) + Math.abs(data[i + 2]! - 0x77) > 60; };
    let [corner, elsewhere] = [0, 0];
    for (let y = 0; y < info.height; y++) for (let x = 0; x < info.width; x++) if (differs(x, y)) { if (x > 480 && y > 560) corner++; else elsewhere++; }
    expect(corner).toBeGreaterThan(300);
    expect(elsewhere).toBe(0);
  });

  it("does not offer online payment without a payout account", async () => {
    await expect(createListing(seller, await draft({ allowOnline: true }))).rejects.toMatchObject({ fields: { allowOnline: expect.any(String) } });
  });

  it("counts one view a day per person and ignores the owner", async () => {
    const l = await makeListing(seller.id);
    await Promise.all([recordView(l.id, buyer, "ip"), recordView(l.id, buyer, "ip"), recordView(l.id, seller, "ip"), recordView(l.id, null, "1.2.3.4")]);
    expect((await db.listing.findUniqueOrThrow({ where: { id: l.id } })).viewCount).toBe(2);
  });
});

describe("media", () => {
  it("re-encodes photos without their location data", async () => {
    const asset = await uploadMedia(seller, await photo());
    const { readLocal } = await import("@/integrations/storage");
    const { default: sharp } = await import("sharp");
    const stored = (await readLocal((await db.mediaAsset.findUniqueOrThrow({ where: { id: asset.id } })).storageKey))!;
    const meta = await sharp(stored).metadata();
    expect(meta.format).toBe("webp");
    expect(meta.exif).toBeUndefined();
  });
  it("judges files by content, not by name", async () => {
    await expect(uploadMedia(seller, new File(["<script>alert(1)</script>".repeat(5)], "photo.jpg", { type: "image/jpeg" }))).rejects.toMatchObject({ code: "VALIDATION" });
  });
});

describe("search", () => {
  beforeEach(async () => {
    const [phones, cars] = [await db.category.findUniqueOrThrow({ where: { slug: "smartphones" } }), await db.category.findUniqueOrThrow({ where: { slug: "cars" } })];
    await makeListing(seller.id, { title: "Samsung Galaxy S23", categoryId: phones.id, priceMinor: 4_000_000, city: "Mumbai", attributes: { brand: "Samsung", storage: "256 GB" } });
    await makeListing(seller.id, { title: "Honda City 2019 petrol", categoryId: cars.id, priceMinor: 75_000_000, city: "Delhi", attributes: { year: 2019, km: 42000, fuel: "Petrol" }, negotiable: false });
    await makeListing(seller.id, { title: "Teak bookshelf", status: "PAUSED" });
    await makeListing(seller.id);
  });
  const titles = async (q: Record<string, string>) => (await search(q)).items.map((i) => i.title);

  it("matches words, typos, attributes and stems", async () => {
    expect(await titles({ q: "samsung" })).toEqual(["Samsung Galaxy S23"]);
    expect(await titles({ q: "samsng galxy" })).toEqual(["Samsung Galaxy S23"]);
    expect(await titles({ q: "256 GB" })).toEqual(["Samsung Galaxy S23"]);
    expect(await titles({ q: "tables" })).toEqual(["Teak wood dining table"]);
  });
  it("filters by category tree, price, place, radius and attributes, and hides inactive items", async () => {
    expect(await titles({ category: "vehicles" })).toEqual(["Honda City 2019 petrol"]);
    expect(await titles({ category: "cars", "a.year.min": "2020" })).toEqual([]);
    expect(await titles({ category: "cars", "a.year.min": "2018", "a.fuel": "Petrol,Diesel" })).toHaveLength(1);
    expect(await titles({ max: "20000" })).toEqual(["Teak wood dining table"]);
    expect(await titles({ city: "Mumbai" })).toEqual(["Samsung Galaxy S23"]);
    expect((await titles({ city: "Mumbai", radius: "150" })).sort()).toEqual(["Samsung Galaxy S23", "Teak wood dining table"]);
    expect(await titles({ sort: "price-desc" })).toEqual(["Honda City 2019 petrol", "Samsung Galaxy S23", "Teak wood dining table"]);
    expect(await titles({ category: "nope" })).toEqual([]);
  });
  it("treats hostile input as text", async () => {
    expect(await titles({ q: "'; DROP TABLE \"Listing\"; --" })).toEqual([]);
    expect(await titles({ q: "((( & | !", city: "x' OR 1=1", min: "abc", page: "-4", sort: "evil" })).toEqual([]);
    expect(await db.listing.count()).toBe(4);
  });
});

describe("direct purchase", () => {
  it("runs from offer to review", async () => {
    const l = await makeListing(seller.id);
    const address = await db.address.create({ data: { userId: buyer.id, label: "Home", recipient: "Asha", phone: "9876543210", line1: "12 MG Road", city: "Pune", state: "Maharashtra", pincode: "411001" } });
    const r = await createRequest(buyer, { ...request, listingId: l.id, offer: 1_100_000, fulfilment: "DELIVERY", addressId: address.id });
    const { orderId } = await respondToRequest(seller, r.id, { accept: true, note: null });
    let o = await getOrder(seller, orderId!);
    expect(o).toMatchObject({ status: "CONFIRMED", totalMinor: 1_100_000, paymentStatus: "UNPAID", shippingAddress: { line1: "12 MG Road" }, buyer: { phone: "9876543210" } });
    await actOnOrder(seller, orderId!, "mark-paid", null);
    await actOnOrder(seller, orderId!, "dispatch", "Bus parcel 1234");
    expect((await db.listing.findUniqueOrThrow({ where: { id: l.id } })).status).toBe("SOLD");
    await expect(actOnOrder(seller, orderId!, "complete", null)).rejects.toMatchObject({ code: "CONFLICT" });
    await expect(writeReview(buyer, orderId!, { rating: 5, comment: null })).rejects.toMatchObject({ code: "CONFLICT" });
    await actOnOrder(buyer, orderId!, "complete", null);
    const review = await writeReview(buyer, orderId!, { rating: 4, comment: "Solid table" });
    await expect(writeReview(buyer, orderId!, { rating: 1, comment: null })).rejects.toMatchObject({ code: "CONFLICT" });
    await writeReview(seller, orderId!, { rating: 5, comment: null });
    expect(await db.sellerProfile.findUniqueOrThrow({ where: { userId: seller.id } })).toMatchObject({ ratingCount: 1, ratingSum: 4 });
    await setReviewHidden(admin, review.id, true);
    expect(await db.sellerProfile.findUniqueOrThrow({ where: { userId: seller.id } })).toMatchObject({ ratingCount: 0, ratingSum: 0 });
    o = await getOrder(buyer, orderId!);
    expect(o.events.map((e) => e.type)).toEqual(["created", "confirmed", "paid-direct", "dispatched", "completed"]);
    await expect(getOrder(await makeUser("Nosy", ["BUYER"]), orderId!)).rejects.toMatchObject({ code: "NOT_FOUND" });
  });

  it("never sells the same item twice", async () => {
    const l = await makeListing(seller.id);
    const buyers = await Promise.all(["A1", "B2", "C3"].map((n) => makeUser(n, ["BUYER"])));
    const requests = await Promise.all(buyers.map((b) => createRequest(b, { ...request, listingId: l.id, offer: 1_250_000 })));
    const results = await Promise.allSettled(requests.map((r) => respondToRequest(seller, r.id, { accept: true, note: null })));
    expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(1);
    expect(await db.order.count()).toBe(1);
    expect(await db.purchaseRequest.count({ where: { status: "PENDING" } })).toBe(2);
  });

  it("lets either accept or withdraw win, never both", async () => {
    const l = await makeListing(seller.id);
    const r = await createRequest(buyer, { ...request, listingId: l.id, offer: 1_250_000 });
    const results = await Promise.allSettled([withdrawRequest(buyer, r.id), respondToRequest(seller, r.id, { accept: true, note: null })]);
    expect(results.filter((x) => x.status === "fulfilled")).toHaveLength(1);
  });

  it("applies the offer rules", async () => {
    const fixed = await makeListing(seller.id, { negotiable: false });
    await expect(createRequest(buyer, { ...request, listingId: fixed.id, offer: 100_000 })).rejects.toMatchObject({ fields: { offer: expect.any(String) } });
    await expect(createRequest(buyer, { ...request, listingId: fixed.id, offer: 1_250_000, quantity: 5 })).rejects.toMatchObject({ fields: { quantity: expect.any(String) } });
    await expect(createRequest(await makeUser("New", ["BUYER"], { verified: false }), { ...request, listingId: fixed.id, offer: 1_250_000 })).rejects.toMatchObject({ code: "EMAIL_UNVERIFIED" });
    await createRequest(buyer, { ...request, listingId: fixed.id, offer: 1_250_000 });
    await expect(createRequest(buyer, { ...request, listingId: fixed.id, offer: 1_250_000 })).rejects.toMatchObject({ code: "CONFLICT" });
    const both = { ...seller, roles: ["BUYER", "SELLER"] } as Actor;
    await expect(createRequest(both, { ...request, listingId: fixed.id, offer: 1_250_000 })).rejects.toMatchObject({ code: "CONFLICT" });
  });
});

describe("messaging", () => {
  it("delivers, tracks unread, and respects blocks", async () => {
    const l = await makeListing(seller.id);
    const { conversationId } = await startConversation(buyer, l.id, "Is this available?");
    expect((await getUnreadCounts(seller.id)).messages).toBe(1);
    expect(await readMessages(seller, conversationId)).toMatchObject([{ body: "Is this available?", mine: false }]);
    expect((await getUnreadCounts(seller.id)).messages).toBe(0);
    await sendMessage(seller, conversationId, "Yes, it is");
    expect((await startConversation(buyer, l.id, "Great")).conversationId).toBe(conversationId);
    await expect(getConversation(admin, conversationId)).rejects.toMatchObject({ code: "NOT_FOUND" });
    await setBlock(seller, buyer.id, true);
    await expect(sendMessage(buyer, conversationId, "Hello?")).rejects.toMatchObject({ code: "FORBIDDEN" });
    await expect(createRequest(buyer, { ...request, listingId: l.id, offer: 1_250_000 })).rejects.toMatchObject({ code: "FORBIDDEN" });
  });
});

describe("platform", () => {
  it("limits attempts atomically", async () => {
    const results = await Promise.allSettled(Array.from({ length: 12 }, () => consume({ name: "t", limit: 5, windowSec: 60 }, "someone")));
    expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(5);
  });

  it("completes stale orders and reports analytics", async () => {
    const l = await makeListing(seller.id);
    const r = await createRequest(buyer, { ...request, listingId: l.id, offer: 1_250_000 });
    const { orderId } = await respondToRequest(seller, r.id, { accept: true, note: null });
    await actOnOrder(seller, orderId!, "dispatch", null);
    await db.order.update({ where: { id: orderId! }, data: { dispatchedAt: new Date(Date.now() - 20 * 86_400_000) } });
    expect(await autoCompleteOrders()).toBe(1);
    const s = await getSellerAnalytics(seller, 30);
    expect(s).toMatchObject({ orders: 1, revenueMinor: 1_250_000 });
    expect(s.sales).toHaveLength(30);
    expect(s.sales.at(-1)!.value).toBe(1_250_000);
    expect(await getBuyerSummary(buyer)).toMatchObject({ purchases: 1, spentMinor: 1_250_000 });
    expect(await getAdminAnalytics(admin)).toMatchObject({ orders: 1, volumeMinor: 1_250_000, sellers: 1 });
    await expect(getSellerAnalytics(buyer)).rejects.toMatchObject({ code: "FORBIDDEN" });
    expect(Object.values(await runMaintenance())).not.toContain("failed");
  });
});
