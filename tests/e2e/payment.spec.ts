import { expect, test, type Page } from "@playwright/test";
import { TestGateway } from "../support/gateway";
import { E2E, session } from "./environment";
import { post, said } from "./helpers";

// The provider's own window cannot run here. This stand-in only reports that it closed, as the real one does;
// whether money arrived is decided by the gateway server, which the app must ask.
const checkoutScript = `window.Razorpay = class { constructor(o) { this.o = o; } open() { window.__checkout = this.o; } };`;
const gateway = new TestGateway();
test.describe.configure({ mode: "serial" });
test.beforeAll(() => gateway.start(4699));
test.afterAll(() => gateway.stop());

async function buy(page: Page, slug: string) {
  await page.route("https://checkout.razorpay.com/v1/checkout.js", (r) => r.fulfill({ contentType: "text/javascript", body: checkoutScript }));
  await page.goto(`/l/${slug}`);
  await page.getByRole("button", { name: /Buy now/ }).click();
  await page.getByRole("button", { name: "Continue to payment" }).click();
  await expect.poll(() => page.evaluate(() => (window as never as { __checkout?: { order_id: string } }).__checkout?.order_id)).toBeTruthy();
  return gateway.latest();
}
const close = (page: Page) => page.evaluate(() => (window as never as { __checkout: { handler(): void } }).__checkout.handler());

test("an online purchase is confirmed only by the provider, and the seller can refund it", async ({ browser }) => {
  const buyer = await (await browser.newContext({ ...session("asha"), baseURL: E2E.APP_URL })).newPage();
  const order = await buy(buyer, "samsung-galaxy-s23-256-gb-with-bill-demo");
  expect(gateway.orders.get(order)!.body).toMatchObject({ amount: 3_490_000, currency: "INR", transfers: [{ account: "acc_farhan", on_hold: false }] });
  gateway.pay(order);
  await close(buyer);
  await expect(buyer.getByRole("region", { name: "Payment" })).toHaveCount(0);
  await said(buyer, "To hand over");
  const id = buyer.url().split("/").pop()!.split("?")[0]!;

  const seller = await (await browser.newContext({ ...session("farhan"), baseURL: E2E.APP_URL })).newPage();
  await seller.goto(`/seller/orders/${id}`);
  await seller.getByRole("button", { name: "Refund buyer" }).click();
  await seller.getByLabel("Reason").fill("Screen cracked while packing");
  await seller.getByRole("button", { name: "Send refund" }).click();
  await said(seller, "Refund started");
  expect(gateway.orders.get(order)!.refunds).toHaveLength(1);
});

test("a browser that claims success without a payment changes nothing; a signed webhook does", async ({ browser, request }) => {
  const buyer = await (await browser.newContext({ ...session("ravi"), baseURL: E2E.APP_URL })).newPage();
  const order = await buy(buyer, "apple-watch-se-44-mm-midnight-demo");
  await close(buyer);
  await said(buyer, "Checking your payment with the provider.");
  const id = buyer.url().split("/").pop()!.split("?")[0]!;
  expect((await (await buyer.request.get(`/api/v1/orders/${id}`)).json()).data.status).toBe("AWAITING_PAYMENT");

  const paid = gateway.pay(order);
  const event = { payment: { entity: { ...paid, order_id: order } } };
  const forged = gateway.razorpayWebhook("payment.captured", event, "evt-1", "wrong-secret");
  expect((await request.post("/api/v1/webhooks/razorpay", { data: Buffer.from(forged.raw), headers: Object.fromEntries(forged.headers) })).status()).toBe(401);
  const real = gateway.razorpayWebhook("payment.captured", event, "evt-1");
  for (let i = 0; i < 2; i++) expect((await request.post("/api/v1/webhooks/razorpay", { data: Buffer.from(real.raw), headers: { "content-type": "application/json", ...Object.fromEntries(real.headers) } })).ok()).toBe(true);
  await expect.poll(async () => (await (await buyer.request.get(`/api/v1/orders/${id}`)).json()).data.status).toBe("CONFIRMED");
  // Someone else cannot read the order or pay for it.
  const stranger = await (await browser.newContext({ ...session("neha"), baseURL: E2E.APP_URL })).newPage();
  expect((await stranger.request.get(`/api/v1/orders/${id}`)).status()).toBe(404);
  expect((await post(stranger, `/orders/${id}/payments`)).status()).toBe(404);
});
