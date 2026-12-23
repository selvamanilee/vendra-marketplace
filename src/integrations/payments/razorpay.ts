import "server-only";
import { createHmac } from "node:crypto";
import { safeEqual, sha256 } from "@/lib/crypto";
import { gatewayFetch, WebhookSignatureError, type PaymentGateway, type PaymentState, type RefundState } from "./types";

type RzpPayment = { id: string; order_id: string; amount: number; currency: string; status: "created" | "authorized" | "captured" | "refunded" | "failed"; method?: string; error_description?: string | null };
type RzpRefund = { id: string; payment_id: string; amount: number; status: "pending" | "processed" | "failed"; receipt?: string | null; notes?: Record<string, string> | [] };
type RzpWebhook = { event: string; payload: { payment?: { entity: RzpPayment }; refund?: { entity: RzpRefund } } };

const paymentState = (p: RzpPayment): PaymentState =>
  p.status === "captured" || p.status === "refunded"
    ? { status: "CAPTURED", providerPaymentId: p.id, amountMinor: p.amount, currency: p.currency, method: p.method }
    : { status: "PENDING", failureReason: p.status === "failed" ? (p.error_description ?? "The payment attempt failed") : undefined };
const refundState = (r: RzpRefund): RefundState => ({
  status: r.status === "processed" ? "PROCESSED" : r.status === "failed" ? "FAILED" : "PENDING",
  providerRefundId: r.id,
  ...(r.status === "failed" && { failureReason: "The provider could not complete the refund" }),
});
const ourId = (r: RzpRefund) => (Array.isArray(r.notes) ? undefined : r.notes?.refund_id) ?? r.receipt ?? undefined;

export function razorpay(config: { keyId: string; keySecret: string; webhookSecret: string; baseUrl?: string }): PaymentGateway {
  const base = `${config.baseUrl ?? "https://api.razorpay.com"}/v1`;
  const headers = { Authorization: `Basic ${Buffer.from(`${config.keyId}:${config.keySecret}`).toString("base64")}`, "Content-Type": "application/json" };
  const call = <T>(path: string, body?: unknown) =>
    gatewayFetch<T>("RAZORPAY", base + path, body ? { method: "POST", headers, body: JSON.stringify(body) } : { headers });

  return {
    provider: "RAZORPAY",
    async createOrder(input) {
      const order = await call<{ id: string }>("/orders", {
        amount: input.amountMinor, currency: input.currency, receipt: input.paymentId, payment_capture: true,
        notes: { payment_id: input.paymentId, order_number: input.orderNumber },
        // Route: the seller's share goes to their own linked account and is never held by the platform.
        transfers: [{ account: input.payoutAccountId, amount: input.sellerShareMinor, currency: input.currency, on_hold: false, notes: { order_number: input.orderNumber } }],
      });
      return { providerOrderId: order.id, session: null };
    },
    async fetchPayment(providerOrderId) {
      const { items } = await call<{ items: RzpPayment[] }>(`/orders/${encodeURIComponent(providerOrderId)}/payments`);
      const paid = items.find((p) => p.status === "captured" || p.status === "refunded");
      return paid ? paymentState(paid) : items[0] ? paymentState(items[0]) : { status: "PENDING" };
    },
    async createRefund(input) {
      return refundState(await call<RzpRefund>(`/payments/${encodeURIComponent(input.providerPaymentId)}/refund`, {
        amount: input.amountMinor, receipt: input.refundId, notes: { refund_id: input.refundId, reason: input.note.slice(0, 200) },
        // Pulls the seller's share back from the linked account.
        reverse_all: 1,
      }));
    },
    async fetchRefund(input) {
      const { items } = await call<{ items: RzpRefund[] }>(`/payments/${encodeURIComponent(input.providerPaymentId)}/refunds?count=100`);
      const match = items.find((r) => ourId(r) === input.refundId);
      return match ? refundState(match) : null;
    },
    verifyWebhook(rawBody, h) {
      const expected = createHmac("sha256", config.webhookSecret).update(rawBody).digest("hex");
      if (!safeEqual(expected, h.get("x-razorpay-signature") ?? "")) throw new WebhookSignatureError("Bad Razorpay signature");
      const { event: type, payload } = JSON.parse(rawBody) as RzpWebhook;
      const eventId = h.get("x-razorpay-event-id") ?? sha256(rawBody);
      if (type.startsWith("refund.") && payload.refund) {
        return { eventId, type, event: { kind: "refund", refundId: ourId(payload.refund.entity), state: refundState(payload.refund.entity) } };
      }
      if ((type.startsWith("payment.") || type === "order.paid") && payload.payment?.entity.order_id) {
        return { eventId, type, event: { kind: "payment", providerOrderId: payload.payment.entity.order_id, state: paymentState(payload.payment.entity) } };
      }
      return { eventId, type, event: null };
    },
  };
}
