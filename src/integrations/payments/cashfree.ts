import "server-only";
import { createHmac } from "node:crypto";
import { safeEqual, sha256 } from "@/lib/crypto";
import { gatewayFetch, WebhookSignatureError, type PaymentGateway, type PaymentState, type RefundState } from "./types";

const API_VERSION = "2026-01-01";
type CfPayment = { cf_payment_id: string | number; payment_status: string; payment_group?: string; payment_message?: string | null; order_amount?: number; order_currency?: string };
type CfRefund = { cf_refund_id?: string | number; refund_id: string; refund_status: string; status_description?: string | null };
type CfWebhook = { type: string; data: { order?: { order_id: string; order_amount: number; order_currency: string }; payment?: CfPayment; refund?: CfRefund } };

const rupees = (minor: number) => Number((minor / 100).toFixed(2));
const paise = (major: number | undefined) => (major === undefined ? undefined : Math.round(major * 100));

const paymentState = (p: CfPayment, order?: { order_amount: number; order_currency: string }): PaymentState =>
  p.payment_status === "SUCCESS"
    ? { status: "CAPTURED", providerPaymentId: String(p.cf_payment_id), amountMinor: paise(order?.order_amount ?? p.order_amount), currency: order?.order_currency ?? p.order_currency, method: p.payment_group }
    : { status: "PENDING", failureReason: ["FAILED", "CANCELLED", "USER_DROPPED"].includes(p.payment_status) ? (p.payment_message ?? "The payment attempt failed") : undefined };
const refundState = (r: CfRefund): RefundState => ({
  status: r.refund_status === "SUCCESS" ? "PROCESSED" : ["CANCELLED", "FAILED"].includes(r.refund_status) ? "FAILED" : "PENDING",
  providerRefundId: r.cf_refund_id === undefined ? undefined : `cf_${r.cf_refund_id}`,
  ...(["CANCELLED", "FAILED"].includes(r.refund_status) && { failureReason: r.status_description ?? "The provider could not complete the refund" }),
});

export function cashfree(config: { appId: string; secretKey: string; mode: "sandbox" | "production"; baseUrl?: string }): PaymentGateway {
  const base = config.baseUrl ? `${config.baseUrl}/pg` : config.mode === "production" ? "https://api.cashfree.com/pg" : "https://sandbox.cashfree.com/pg";
  const headers = { "x-api-version": API_VERSION, "x-client-id": config.appId, "x-client-secret": config.secretKey, "Content-Type": "application/json" };
  const get = <T>(path: string) => gatewayFetch<T>("CASHFREE", base + path, { headers });
  const post = <T>(path: string, body: unknown, idempotencyKey: string) =>
    gatewayFetch<T>("CASHFREE", base + path, { method: "POST", headers: { ...headers, "x-idempotency-key": idempotencyKey }, body: JSON.stringify(body) });

  return {
    provider: "CASHFREE",
    async createOrder(input) {
      const order = await post<{ order_id: string; payment_session_id: string }>("/orders", {
        order_id: input.paymentId, order_amount: rupees(input.amountMinor), order_currency: input.currency, order_note: input.orderNumber,
        customer_details: { customer_id: input.buyer.id, customer_name: input.buyer.name, customer_email: input.buyer.email, customer_phone: input.buyer.phone },
        order_meta: { return_url: input.returnUrl, notify_url: input.notifyUrl },
        order_expiry_time: input.expiresAt.toISOString(),
        // Easy Split: the seller's share settles straight to their vendor account.
        order_splits: [{ vendor_id: input.payoutAccountId, amount: rupees(input.sellerShareMinor) }],
      }, input.paymentId);
      return { providerOrderId: order.order_id, session: order.payment_session_id };
    },
    async fetchPayment(providerOrderId) {
      const path = `/orders/${encodeURIComponent(providerOrderId)}`;
      const payments = await get<CfPayment[]>(`${path}/payments`);
      const paid = payments.find((p) => p.payment_status === "SUCCESS");
      if (paid) return paymentState(paid);
      const order = await get<{ order_status: string }>(path);
      if (["EXPIRED", "TERMINATED"].includes(order.order_status)) return { status: "FAILED", failureReason: "The payment window closed" };
      return payments[0] ? paymentState(payments[0]) : { status: "PENDING" };
    },
    async createRefund(input) {
      return refundState(await post<CfRefund>(`/orders/${encodeURIComponent(input.providerOrderId)}/refunds`, {
        refund_id: input.refundId, refund_amount: rupees(input.amountMinor), refund_note: input.note.slice(0, 100).padEnd(3, "."),
        refund_splits: [{ vendor_id: input.payoutAccountId, amount: rupees(input.sellerShareMinor) }],
      }, input.refundId));
    },
    async fetchRefund(input) {
      const refunds = await get<CfRefund[]>(`/orders/${encodeURIComponent(input.providerOrderId)}/refunds`);
      const match = refunds.find((r) => r.refund_id === input.refundId);
      return match ? refundState(match) : null;
    },
    verifyWebhook(rawBody, h) {
      const expected = createHmac("sha256", config.secretKey).update((h.get("x-webhook-timestamp") ?? "") + rawBody).digest("base64");
      if (!safeEqual(expected, h.get("x-webhook-signature") ?? "")) throw new WebhookSignatureError("Bad Cashfree signature");
      const { type, data } = JSON.parse(rawBody) as CfWebhook;
      const eventId = h.get("x-idempotency-key") ?? sha256(rawBody);
      if (data.refund) return { eventId, type, event: { kind: "refund", refundId: data.refund.refund_id, state: refundState(data.refund) } };
      if (data.payment && data.order) return { eventId, type, event: { kind: "payment", providerOrderId: data.order.order_id, state: paymentState(data.payment, data.order) } };
      return { eventId, type, event: null };
    },
  };
}
