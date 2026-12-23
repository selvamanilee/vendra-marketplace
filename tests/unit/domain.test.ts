import { describe, expect, it } from "vitest";
import { citiesWithin, distanceKm, findCity } from "@/config/locations";
import { redact } from "@/lib/logger";
import { formatMoney, formatMoneyCompact, splitFee, toMinor } from "@/lib/money";
import { fillDays, percentChange } from "@/modules/analytics/domain";
import { breaksTree, validateAttributes } from "@/modules/categories/domain";
import { can, homeFor, safeRedirect } from "@/modules/identity/domain";
import { passwordSchema, phoneSchema } from "@/modules/identity/schemas";
import { availableActions, canTransition, containsContact, flagKeywords, needsReview, reviewFlags } from "@/modules/listings/domain";
import { priceSchema, searchSchema } from "@/modules/listings/schemas";
import { sniff } from "@/modules/media/domain";
import { allowedActions, paymentStatusAfterRefunds, revealsAddress } from "@/modules/orders/domain";
import { decide, refundable, sellerPart } from "@/modules/payments/domain";
import { outstanding, policyFromSlug, policySlug } from "@/modules/policies/domain";
import { sellerProfileSchema } from "@/modules/sellers/schemas";
import { hashPassword, verifyPassword } from "@/lib/crypto";

describe("money", () => {
  it("works in whole paise", () => {
    expect(toMinor(1999.99)).toBe(199_999);
    expect(toMinor(1.005 * 100)).toBe(10050);
    expect(formatMoney(12_34_567_00)).toBe("₹12,34,567");
    expect(formatMoney(12_345)).toBe("₹123.45");
  });
  it("shortens amounts the same way on every platform", () => {
    expect([0, 95_000, 5_000_000, 12_00_000_00, 3_40_00_000_00].map((n) => formatMoneyCompact(n))).toEqual(["₹0", "₹950", "₹50K", "₹12L", "₹3.4Cr"]);
  });
  it("splits fees without losing a paisa", () => {
    for (const total of [1, 99, 101, 333_333, 1_999_999_999]) for (const bps of [0, 1, 250, 3000]) {
      const { feeMinor, sellerShareMinor } = splitFee(total, bps);
      expect(feeMinor + sellerShareMinor).toBe(total);
      expect(feeMinor).toBeGreaterThanOrEqual(0);
    }
  });
  it("validates prices", () => {
    expect(priceSchema.parse("1,5".replace(",", ""))).toBe(1500);
    for (const bad of ["", "0", "-5", "1.234", "NaN", "20000001"]) expect(priceSchema.safeParse(bad).success, bad).toBe(false);
  });
});

describe("order state machine", () => {
  const order = (status: never, paymentMethod: never = "DIRECT" as never, paymentStatus: never = "UNPAID" as never) => ({ status, paymentMethod, paymentStatus });
  it.each([
    ["AWAITING_PAYMENT", "buyer", ["cancel"]], ["AWAITING_PAYMENT", "seller", ["cancel"]],
    ["CONFIRMED", "buyer", ["cancel"]], ["CONFIRMED", "seller", ["dispatch", "mark-paid", "cancel"]],
    ["DISPATCHED", "buyer", ["complete"]], ["DISPATCHED", "seller", ["mark-paid"]], ["DISPATCHED", "admin", ["cancel"]],
    ["COMPLETED", "buyer", []], ["CANCELLED", "buyer", []], ["CANCELLED", "seller", []], ["CANCELLED", "admin", []],
  ])("%s as %s", (status, party, expected) => expect(allowedActions(order(status as never), party as never)).toEqual(expected));
  it("never lets a seller declare an online order paid", () => {
    expect(allowedActions(order("CONFIRMED" as never, "ONLINE" as never), "seller")).not.toContain("mark-paid");
  });
  it("hides the address until the sale is firm", () => {
    expect(["AWAITING_PAYMENT", "CANCELLED"].some((s) => revealsAddress(s as never))).toBe(false);
  });
  it("derives payment status from refunds", () => {
    expect([[0, 0], [100, 0], [100, 40], [100, 100]].map(([c, r]) => paymentStatusAfterRefunds(c!, r!))).toEqual(["UNPAID", "PAID", "PARTIALLY_REFUNDED", "REFUNDED"]);
  });
});

describe("payment decisions", () => {
  const payment = { status: "PENDING", amountMinor: 5000, currency: "INR" };
  const open = { status: "AWAITING_PAYMENT", paymentStatus: "UNPAID" };
  const paid = { status: "CAPTURED", amountMinor: 5000, currency: "INR" } as const;
  it.each([
    [payment, open, paid, "confirm"], [payment, { ...open, status: "CANCELLED" }, paid, "refund-late"], [payment, { status: "CONFIRMED", paymentStatus: "PAID" }, paid, "refund-late"],
    [payment, open, { ...paid, amountMinor: 4999 }, "mismatch"], [payment, open, { ...paid, currency: "USD" }, "mismatch"], [payment, open, { status: "CAPTURED" }, "mismatch"],
    [{ ...payment, status: "CAPTURED" }, open, paid, "ignore"], [{ ...payment, status: "FAILED" }, open, paid, "confirm"], [{ ...payment, status: "FAILED" }, open, { status: "FAILED" }, "ignore"],
    [payment, open, { status: "PENDING" }, "ignore"], [payment, open, { status: "PENDING", failureReason: "declined" }, "note-failure"], [payment, open, { status: "FAILED" }, "fail"],
  ] as const)("case %#", (p, o, s, expected) => expect(decide(p, o, s)).toBe(expected));
  it("counts every refund that has not failed", () => {
    expect(refundable(1000, [{ amountMinor: 300, status: "PENDING" }, { amountMinor: 200, status: "FAILED" }, { amountMinor: 100, status: "PROCESSED" }])).toBe(600);
    expect(sellerPart(1000, { amountMinor: 10_000, sellerShareMinor: 9750 })).toBe(975);
  });
});

describe("listing rules", () => {
  it("flags whole words only", () => {
    expect(flagKeywords("Toy GUN, first-copy watch", ["gun", "first copy"])).toEqual(["gun", "first copy"]);
    expect(flagKeywords("Gunmetal lamp by Gunnebo", ["gun"])).toEqual([]);
  });
  it("spots contact details without tripping on specifications", () => {
    for (const s of ["call 98765 43210", "+91-9876543210", "me@shop.in", "wa.me/91"]) expect(containsContact(s), s).toBe(true);
    for (const s of ["5000 mAh, 128 GB, 2021", "price 1250000", "model 12345"]) expect(containsContact(s), s).toBe(false);
    expect(reviewFlags({ title: "Lamp", description: "nice", priceMinor: 100 }, [])).toEqual(["unusually-low-price"]);
  });
  it("re-reviews content, not price, whatever the key order", () => {
    const a = { title: "x", attributes: { a: 1, b: 2 }, mediaIds: ["1"], priceMinor: 1 };
    expect(needsReview(a, { ...a, attributes: { b: 2, a: 1 }, priceMinor: 9 })).toBe(false);
    expect(needsReview(a, { ...a, mediaIds: ["2"] })).toBe(true);
  });
  it("has no way out of removal, and none for reserved items", () => {
    expect(availableActions("REMOVED")).toEqual([]);
    expect(availableActions("RESERVED")).toEqual([]);
    expect(canTransition("PENDING_REVIEW", "resume")).toBe(false);
  });
  it("tolerates a hand-edited search URL", () => {
    expect(searchSchema.parse({ page: "x", sort: "?", condition: "GOOD,FAIR", "a.year.min": "2019", min: "" })).toMatchObject({ page: 1, sort: "relevance", condition: ["GOOD", "FAIR"], attributes: { "year.min": "2019" } });
  });
});

describe("categories", () => {
  const defs = [{ key: "year", label: "Year", type: "number", options: [], required: true, filterable: true }, { key: "fuel", label: "Fuel", type: "select", options: ["Petrol", "Diesel"], required: false, filterable: true }] as never;
  it("keeps declared attributes and reports bad ones", () => {
    expect(validateAttributes(defs, { year: "2019", fuel: "Petrol", x: 1 })).toEqual({ values: { year: 2019, fuel: "Petrol" }, errors: {} });
    expect(Object.keys(validateAttributes(defs, { fuel: "Coal" }).errors)).toEqual(["attributes.year", "attributes.fuel"]);
  });
  it("refuses loops and a third level", () => {
    const rows = [{ id: "a", parentId: null }, { id: "b", parentId: "a" }];
    expect([breaksTree("a", "a", rows), breaksTree("c", "b", rows), breaksTree("a", "x", rows), breaksTree("c", "a", rows)]).toEqual([true, true, true, false]);
  });
});

describe("identity", () => {
  it("grants by role", () => {
    expect(can({ roles: ["MODERATOR"] }, "admin:moderate")).toBe(true);
    expect(can({ roles: ["MODERATOR"] }, "admin:payments")).toBe(false);
    expect(can({ roles: ["ADMIN"] }, "seller:sell")).toBe(false);
    expect(can(null, "buyer:portal")).toBe(false);
    expect(homeFor(["BUYER", "SELLER"])).toBe("/seller");
  });
  it("only redirects within the site", () => {
    for (const bad of ["//evil.com", "https://evil.com", "/\\evil.com", "javascript:alert(1)", "", null, "/a\nb"]) expect(safeRedirect(bad, "/ok")).toBe("/ok");
    expect(safeRedirect("/buyer/orders?x=1", "/ok")).toBe("/buyer/orders?x=1");
  });
  it("normalises phones and rejects weak passwords", () => {
    for (const p of ["+91 98765 43210", "098765-43210", "9876543210"]) expect(phoneSchema.parse(p)).toBe("9876543210");
    expect(phoneSchema.safeParse("12345").success).toBe(false);
    for (const p of ["short", "aaaaaaaaaaaa", "password123"]) expect(passwordSchema.safeParse(p).success).toBe(false);
  });
  it("hashes passwords with a unique salt", async () => {
    const [a, b] = [await hashPassword("correct horse"), await hashPassword("correct horse")];
    expect(a).not.toBe(b);
    expect([await verifyPassword("correct horse", a), await verifyPassword("wrong", a), await verifyPassword("x", null)]).toEqual([true, false, false]);
  });
  it("makes businesses identify themselves", () => {
    const base = { displayName: "Shop", type: "BUSINESS", city: "Pune" };
    expect(sellerProfileSchema.safeParse(base).success).toBe(false);
    expect(sellerProfileSchema.safeParse({ ...base, type: "INDIVIDUAL" }).success).toBe(true);
    expect(sellerProfileSchema.safeParse({ ...base, type: "INDIVIDUAL", gstin: "bad" }).success).toBe(false);
  });
});

describe("the rest", () => {
  it("asks sellers, and only sellers, for the seller agreement", () => {
    const docs = [{ id: "1", type: "TERMS", requiresConsent: true }, { id: "2", type: "SELLER_AGREEMENT", requiresConsent: true }, { id: "3", type: "COOKIES", requiresConsent: false }] as never;
    expect(outstanding(docs, new Set(), ["BUYER"]).map((p) => p.id)).toEqual(["1"]);
    expect(outstanding(docs, new Set(["1"]), ["BUYER", "SELLER"]).map((p) => p.id)).toEqual(["2"]);
    expect(policyFromSlug(policySlug("SELLER_AGREEMENT"))).toBe("SELLER_AGREEMENT");
    expect(policyFromSlug("constructor")).toBeNull();
  });
  it("identifies files by signature", () => {
    const b = (...x: number[]) => Uint8Array.from([...x, ...Array(12).fill(0)]);
    expect(sniff(b(0xff, 0xd8, 0xff))).toBe("image/jpeg");
    expect(sniff(new TextEncoder().encode("\0\0\0\x18ftypmp42...."))).toBe("video/mp4");
    expect(sniff(new TextEncoder().encode("<svg onload=alert(1)>"))).toBeNull();
  });
  it("fills quiet days", () => {
    expect(fillDays([{ day: "2026-03-01", value: 4 }], 3, "2026-03-02")).toEqual([{ day: "2026-02-28", value: 0 }, { day: "2026-03-01", value: 4 }, { day: "2026-03-02", value: 0 }]);
    expect([percentChange(150, 100), percentChange(5, 0)]).toEqual([50, null]);
  });
  it("measures distance", () => {
    expect(distanceKm(findCity("Mumbai")!, findCity("Pune")!)).toBeCloseTo(120, -1);
    expect(citiesWithin("Mumbai", 60)).toEqual(["Mumbai", "Navi Mumbai", "Thane"]);
  });
  it("keeps secrets and personal data out of logs", () => {
    expect(redact({ email: "a@b.c", nested: { apiToken: "x", ok: 1 }, passwordHash: "y" })).toEqual({ email: "[redacted]", nested: { apiToken: "[redacted]", ok: 1 }, passwordHash: "[redacted]" });
  });
});
