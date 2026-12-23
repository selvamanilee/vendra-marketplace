import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { db } from "@/lib/db";
import type { Actor } from "@/modules/identity/domain";
import { actOnOrder, buyNow, expireOrders } from "@/modules/orders/service";
import { receiveWebhook, reconcile, refundOrder, resolveMismatch, startPayment, syncOwnPayment } from "@/modules/payments/service";
import { TestGateway } from "../support/gateway";
import { activatePayout, makeListing, makeUser, resetDatabase } from "../support/world";

const gw = new TestGateway();
let buyer: Actor, seller: Actor, admin: Actor;
beforeAll(() => gw.start());
afterAll(async () => { await gw.stop(); await db.$disconnect(); });
beforeEach(async () => {
  gw.reset();
  await resetDatabase();
  [buyer, seller, admin] = [await makeUser("Asha Buyer", ["BUYER"]), await makeUser("Ravi Seller", ["SELLER"]), await makeUser("Ann Admin", ["ADMIN"])];
});

const order = (id: string) => db.order.findUniqueOrThrow({ where: { id }, include: { payments: true, refunds: true, listing: true } });
async function checkout(provider: "RAZORPAY" | "CASHFREE" = "RAZORPAY", feeBps = 0) {
  await activatePayout(seller.id, provider);
  if (feeBps) await db.setting.create({ data: { key: "commerce", value: { platformFeeBps: feeBps } } });
  const listing = await makeListing(seller.id);
  const { id } = await buyNow(buyer, { listingId: listing.id, quantity: 1, fulfilment: "MEETUP", addressId: null });
  const session = await startPayment(buyer, id);
  const payment = await db.payment.findUniqueOrThrow({ where: { id: session.paymentId } });
  return { id, listing, session, payment, gatewayOrder: payment.providerOrderId! };
}
const captured = (p: { id: string; amount: number }, orderId: string) => ({ payment: { entity: { ...p, order_id: orderId, currency: "INR", status: "captured", method: "upi", email: "private@example.com", contact: "+919999999999" } } });

describe("checkout", () => {
  it("splits the charge to the seller's own account without a hold", async () => {
    const { gatewayOrder, session } = await checkout("RAZORPAY", 250);
    const sent = gw.orders.get(gatewayOrder)!.body;
    expect(sent.amount).toBe(1_250_000);
    expect(sent.transfers).toEqual([expect.objectContaining({ account: "acc_seller1", amount: 1_218_750, on_hold: false })]);
    expect(session.razorpay).toEqual({ keyId: "rzp_test_key", orderId: gatewayOrder });
  });

  it("resumes the same attempt, and parallel clicks never create two", async () => {
    const { id, session } = await checkout();
    expect((await startPayment(buyer, id)).paymentId).toBe(session.paymentId);
    await db.payment.update({ where: { id: session.paymentId }, data: { status: "FAILED" } });
    await Promise.allSettled([startPayment(buyer, id), startPayment(buyer, id), startPayment(buyer, id)]);
    expect(await db.payment.count({ where: { orderId: id, status: { in: ["CREATED", "PENDING"] } } })).toBe(1);
  });

  it("lets the buyer retry after the provider was down", async () => {
    await activatePayout(seller.id);
    const listing = await makeListing(seller.id);
    const { id } = await buyNow(buyer, { listingId: listing.id, quantity: 1, fulfilment: "MEETUP", addressId: null });
    gw.mode = "down";
    await expect(startPayment(buyer, id)).rejects.toMatchObject({ code: "UNAVAILABLE" });
    gw.mode = "ok";
    expect((await startPayment(buyer, id)).razorpay).not.toBeNull();
  });

  it("does not confirm when the browser returns without a real payment", async () => {
    const { id, session } = await checkout();
    expect(await syncOwnPayment(buyer, session.paymentId)).toMatchObject({ payment: "PENDING", order: "AWAITING_PAYMENT" });
    expect((await order(id)).paymentStatus).toBe("UNPAID");
  });

  it("confirms when the gateway itself reports the capture, for either provider", async () => {
    for (const provider of ["RAZORPAY", "CASHFREE"] as const) {
      gw.reset(); await resetDatabase();
      [buyer, seller] = [await makeUser("B", ["BUYER"]), await makeUser("S", ["SELLER"])];
      const { session, gatewayOrder } = await checkout(provider);
      gw.pay(gatewayOrder);
      expect(await syncOwnPayment(buyer, session.paymentId)).toMatchObject({ payment: "CAPTURED", order: "CONFIRMED", paymentStatus: "PAID" });
    }
  });

  it("keeps other people out of a payment", async () => {
    const { id, session } = await checkout();
    const stranger = await makeUser("Stranger", ["BUYER"]);
    await expect(startPayment(stranger, id)).rejects.toMatchObject({ code: "NOT_FOUND" });
    await expect(syncOwnPayment(stranger, session.paymentId)).rejects.toMatchObject({ code: "NOT_FOUND" });
  });
});

describe("webhooks", () => {
  it("rejects a forged signature and changes nothing", async () => {
    const { id, gatewayOrder } = await checkout();
    const { raw, headers } = gw.razorpayWebhook("payment.captured", captured(gw.pay(gatewayOrder), gatewayOrder), "e1", "wrong");
    await expect(receiveWebhook("RAZORPAY", raw, headers)).rejects.toMatchObject({ code: "UNAUTHENTICATED" });
    expect((await order(id)).status).toBe("AWAITING_PAYMENT");
    expect(await db.webhookEvent.count()).toBe(0);
  });

  it("rejects a body altered after signing", async () => {
    const { gatewayOrder } = await checkout("CASHFREE");
    const { raw, headers } = gw.cashfreeWebhook("PAYMENT_SUCCESS_WEBHOOK", { order: { order_id: gatewayOrder, order_amount: 1, order_currency: "INR" }, payment: { cf_payment_id: 1, payment_status: "SUCCESS" } });
    await expect(receiveWebhook("CASHFREE", raw.replace(":1,", ":12500,"), headers)).rejects.toMatchObject({ code: "UNAUTHENTICATED" });
  });

  it("applies duplicate and simultaneous deliveries exactly once", async () => {
    const { id, gatewayOrder } = await checkout();
    const p = gw.pay(gatewayOrder);
    const a = gw.razorpayWebhook("payment.captured", captured(p, gatewayOrder), "e1");
    const b = gw.razorpayWebhook("order.paid", captured(p, gatewayOrder), "e2");
    await Promise.all([receiveWebhook("RAZORPAY", a.raw, a.headers), receiveWebhook("RAZORPAY", b.raw, b.headers)]);
    expect(await receiveWebhook("RAZORPAY", a.raw, a.headers)).toEqual({ duplicate: true });
    expect(await db.orderEvent.count({ where: { orderId: id, type: "paid" } })).toBe(1);
    expect((await order(id)).status).toBe("CONFIRMED");
  });

  it("stores no contact details from the payload", async () => {
    const { gatewayOrder } = await checkout();
    const w = gw.razorpayWebhook("payment.captured", captured(gw.pay(gatewayOrder), gatewayOrder));
    await receiveWebhook("RAZORPAY", w.raw, w.headers);
    expect(JSON.stringify(await db.webhookEvent.findMany())).not.toMatch(/private@example|99999/);
  });

  it("confirms a Cashfree order", async () => {
    const { id, gatewayOrder } = await checkout("CASHFREE");
    const w = gw.cashfreeWebhook("PAYMENT_SUCCESS_WEBHOOK", { order: { order_id: gatewayOrder, order_amount: 12500, order_currency: "INR" }, payment: { cf_payment_id: 991, payment_status: "SUCCESS", payment_group: "upi" } });
    await receiveWebhook("CASHFREE", w.raw, w.headers);
    expect(await order(id)).toMatchObject({ status: "CONFIRMED", payments: [{ status: "CAPTURED", providerPaymentId: "991", method: "upi" }] });
  });

  it("lets the buyer try again after a failed attempt", async () => {
    const { id, gatewayOrder } = await checkout();
    const failed = gw.razorpayWebhook("payment.failed", { payment: { entity: { id: "pay_x", order_id: gatewayOrder, amount: 1_250_000, currency: "INR", status: "failed", error_description: "Declined by bank" } } });
    await receiveWebhook("RAZORPAY", failed.raw, failed.headers);
    expect((await order(id)).payments[0]).toMatchObject({ status: "PENDING", failureReason: "Declined by bank" });
    const ok = gw.razorpayWebhook("payment.captured", captured(gw.pay(gatewayOrder), gatewayOrder));
    await receiveWebhook("RAZORPAY", ok.raw, ok.headers);
    expect((await order(id)).status).toBe("CONFIRMED");
  });

  it("never confirms an underpayment, and can return what was received", async () => {
    const { id, gatewayOrder, session } = await checkout();
    const w = gw.razorpayWebhook("payment.captured", captured(gw.pay(gatewayOrder, { amount: 100 }), gatewayOrder));
    await receiveWebhook("RAZORPAY", w.raw, w.headers);
    expect(await order(id)).toMatchObject({ status: "AWAITING_PAYMENT", payments: [{ status: "MISMATCH" }] });
    expect(await db.notification.count({ where: { userId: admin.id } })).toBe(1);
    await resolveMismatch(admin, session.paymentId);
    expect((await order(id)).refunds).toMatchObject([{ amountMinor: 100, status: "PROCESSED" }]);
  });
});

describe("expiry", () => {
  const lapse = (id: string) => db.order.update({ where: { id }, data: { paymentDueAt: new Date(Date.now() - 1000) } });

  it("returns stock when nobody paid", async () => {
    const { id } = await checkout();
    expect((await order(id)).listing).toMatchObject({ quantity: 0, status: "RESERVED" });
    await lapse(id);
    expect(await expireOrders()).toBe(1);
    expect(await order(id)).toMatchObject({ status: "CANCELLED", listing: { quantity: 1, status: "ACTIVE" } });
  });

  it("asks the gateway before giving up, so a missed webhook does not cost the buyer the item", async () => {
    const { id, gatewayOrder } = await checkout();
    gw.pay(gatewayOrder);
    await lapse(id);
    expect(await expireOrders()).toBe(0);
    expect((await order(id)).status).toBe("CONFIRMED");
  });

  it("keeps the order while the gateway cannot be reached", async () => {
    const { id } = await checkout();
    await lapse(id);
    gw.mode = "down";
    expect(await expireOrders()).toBe(0);
    expect((await order(id)).status).toBe("AWAITING_PAYMENT");
  });

  it("refunds a payment that lands after the order closed", async () => {
    const { id, gatewayOrder } = await checkout();
    await actOnOrder(buyer, id, "cancel", "Changed my mind");
    const w = gw.razorpayWebhook("payment.captured", captured(gw.pay(gatewayOrder), gatewayOrder));
    await receiveWebhook("RAZORPAY", w.raw, w.headers);
    expect(await order(id)).toMatchObject({ status: "CANCELLED", paymentStatus: "REFUNDED", refunds: [{ status: "PROCESSED", amountMinor: 1_250_000 }], listing: { status: "ACTIVE", quantity: 1 } });
  });
});

describe("refunds", () => {
  async function paid(provider: "RAZORPAY" | "CASHFREE" = "RAZORPAY", feeBps = 0) {
    const c = await checkout(provider, feeBps);
    gw.pay(c.gatewayOrder);
    await syncOwnPayment(buyer, c.session.paymentId);
    return c;
  }

  it("returns everything when a paid order is cancelled, including the seller's share", async () => {
    const { id, gatewayOrder } = await paid();
    await actOnOrder(seller, id, "cancel", "Item got damaged");
    expect(await order(id)).toMatchObject({ status: "CANCELLED", paymentStatus: "REFUNDED" });
    expect(gw.orders.get(gatewayOrder)!.refunds[0]!.body).toMatchObject({ amount: 1_250_000, reverse_all: 1 });
  });

  it("takes only the seller's proportion back through Cashfree splits", async () => {
    const { id, gatewayOrder } = await paid("CASHFREE", 1000);
    await refundOrder(seller, id, { amount: 100_000, reason: "Small scratch" });
    expect(gw.orders.get(gatewayOrder)!.refunds[0]!.body).toMatchObject({ refund_amount: 1000, refund_splits: [{ vendor_id: "vendor_1", amount: 900 }] });
    expect((await order(id)).paymentStatus).toBe("PARTIALLY_REFUNDED");
  });

  it("never refunds more than was paid, even in parallel", async () => {
    const { id, gatewayOrder } = await paid();
    const results = await Promise.allSettled(Array.from({ length: 4 }, () => refundOrder(seller, id, { amount: 500_000, reason: "Agreed discount" })));
    expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(2);
    expect(gw.orders.get(gatewayOrder)!.refunds.reduce((s, r) => s + r.amount, 0)).toBe(1_000_000);
  });

  it("does not send a refund twice when the first reply was lost", async () => {
    const { id, gatewayOrder } = await paid();
    gw.mode = "drop-refund-reply";
    await actOnOrder(buyer, id, "cancel", "Found another one");
    expect((await order(id)).refunds[0]!.status).toBe("REQUESTED");
    gw.mode = "ok";
    await db.$executeRaw`UPDATE "Refund" SET "updatedAt" = now() - interval '1 day'`;
    await reconcile("test", { olderThanMinutes: 0 });
    expect(gw.orders.get(gatewayOrder)!.refunds).toHaveLength(1);
    expect(await order(id)).toMatchObject({ paymentStatus: "REFUNDED", refunds: [{ status: "PROCESSED" }] });
  });

  it("completes a slow refund from its webhook", async () => {
    const { id } = await paid();
    gw.refundStatus = "pending";
    const r = await refundOrder(admin, id, { reason: "Goodwill gesture" });
    expect(r.status).toBe("PENDING");
    expect((await order(id)).paymentStatus).toBe("PAID");
    const { providerRefundId } = await db.refund.findUniqueOrThrow({ where: { id: r.id } });
    const w = gw.razorpayWebhook("refund.processed", { refund: { entity: { id: providerRefundId, amount: r.amountMinor, status: "processed", receipt: r.id, notes: { refund_id: r.id } } } });
    await receiveWebhook("RAZORPAY", w.raw, w.headers);
    expect((await order(id)).paymentStatus).toBe("REFUNDED");
  });

  it("flags a refused refund and frees the amount for another try", async () => {
    const { id } = await paid();
    gw.mode = "reject-refund";
    expect((await refundOrder(seller, id, { reason: "Not as described" })).status).toBe("FAILED");
    gw.mode = "ok";
    expect((await refundOrder(admin, id, { reason: "Trying again" })).status).toBe("PROCESSED");
  });

  it("only the seller or an administrator can refund", async () => {
    const { id } = await paid();
    await expect(refundOrder(buyer, id, { reason: "I want it back" })).rejects.toMatchObject({ code: "NOT_FOUND" });
    await expect(refundOrder(await makeUser("Mod", ["MODERATOR"]), id, { reason: "No permission" })).rejects.toMatchObject({ code: "NOT_FOUND" });
  });
});

describe("reconciliation", () => {
  it("repairs a payment whose webhook never came", async () => {
    const { id, gatewayOrder } = await checkout();
    gw.pay(gatewayOrder);
    expect(await reconcile("test", { olderThanMinutes: 0 })).toMatchObject({ checked: 1, corrected: 1, errors: 0 });
    expect((await order(id)).status).toBe("CONFIRMED");
    expect(await reconcile("test", { olderThanMinutes: 0 })).toMatchObject({ checked: 0 });
  });

  it("records an error and continues when the gateway is down", async () => {
    await checkout();
    gw.mode = "down";
    expect(await reconcile("test", { olderThanMinutes: 0 })).toMatchObject({ checked: 1, errors: 1 });
  });
});
