import type { OrderPaymentStatus, OrderStatus, PaymentMethod } from "@/generated/prisma/enums";

export type OrderAction = "cancel" | "dispatch" | "complete" | "mark-paid";
export type OrderParty = "buyer" | "seller" | "admin";
export type OrderFacts = { status: OrderStatus; paymentMethod: PaymentMethod; paymentStatus: OrderPaymentStatus };

/** The whole order state machine: who may do what, and when. */
export function allowedActions(order: OrderFacts, party: OrderParty): OrderAction[] {
  const actions: OrderAction[] = [];
  const { status, paymentMethod, paymentStatus } = order;
  if (party === "seller") {
    if (status === "CONFIRMED") actions.push("dispatch");
    if (paymentMethod === "DIRECT" && paymentStatus === "UNPAID" && ["CONFIRMED", "DISPATCHED", "COMPLETED"].includes(status)) actions.push("mark-paid");
  }
  // Only the person who received the item can say that they received it.
  if (party === "buyer" && status === "DISPATCHED") actions.push("complete");
  if (status === "AWAITING_PAYMENT" || status === "CONFIRMED" || (status === "DISPATCHED" && party === "admin")) actions.push("cancel");
  return actions;
}

export const canPay = (o: OrderFacts) => o.paymentMethod === "ONLINE" && o.status === "AWAITING_PAYMENT";
export const canReview = (o: Pick<OrderFacts, "status">) => o.status === "COMPLETED";
/** The buyer's address and phone are shared only once the sale is firm. */
export const revealsAddress = (status: OrderStatus) => ["CONFIRMED", "DISPATCHED", "COMPLETED"].includes(status);

export function paymentStatusAfterRefunds(capturedMinor: number, refundedMinor: number): OrderPaymentStatus {
  if (capturedMinor === 0) return "UNPAID";
  if (refundedMinor === 0) return "PAID";
  return refundedMinor >= capturedMinor ? "REFUNDED" : "PARTIALLY_REFUNDED";
}

export const EVENT_LABELS: Record<string, string> = {
  created: "Order placed", confirmed: "Seller accepted", paid: "Payment received", "paid-direct": "Seller confirmed payment",
  dispatched: "Handed over or shipped", completed: "Buyer confirmed receipt", "auto-completed": "Completed automatically",
  cancelled: "Order cancelled", expired: "Payment window closed", "payment-started": "Buyer opened checkout", "payment-mismatch": "Payment amount needs review",
  "refund-requested": "Refund started", "refund-processed": "Refund completed", "refund-failed": "Refund failed",
};
