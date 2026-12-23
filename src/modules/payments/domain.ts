import type { PaymentState } from "@/integrations/payments";

export type Outcome = "confirm" | "refund-late" | "mismatch" | "note-failure" | "fail" | "ignore";

/** Decides what a gateway state means for our records. Pure, so every branch is unit tested. */
export function decide(
  payment: { status: string; amountMinor: number; currency: string },
  order: { status: string; paymentStatus: string },
  state: PaymentState,
): Outcome {
  if (payment.status === "CAPTURED" || payment.status === "MISMATCH") return "ignore";
  if (state.status === "CAPTURED") {
    if (state.amountMinor !== payment.amountMinor || state.currency !== payment.currency) return "mismatch";
    return order.status === "AWAITING_PAYMENT" && order.paymentStatus === "UNPAID" ? "confirm" : "refund-late";
  }
  if (payment.status === "FAILED") return "ignore";
  if (state.status === "FAILED") return "fail";
  return state.failureReason ? "note-failure" : "ignore";
}

/** The part of a refund that comes back out of the seller's settlement. */
export const sellerPart = (refundMinor: number, payment: { amountMinor: number; sellerShareMinor: number }) =>
  Math.round((refundMinor * payment.sellerShareMinor) / payment.amountMinor);

export const refundable = (capturedMinor: number, refunds: { amountMinor: number; status: string }[]) =>
  capturedMinor - refunds.filter((r) => r.status !== "FAILED").reduce((sum, r) => sum + r.amountMinor, 0);
