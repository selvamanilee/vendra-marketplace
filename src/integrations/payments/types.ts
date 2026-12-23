import type { PaymentProvider } from "@/generated/prisma/enums";

export type CreateOrderInput = {
  paymentId: string;
  orderNumber: string;
  amountMinor: number;
  currency: string;
  sellerShareMinor: number;
  payoutAccountId: string;
  buyer: { id: string; name: string; email: string; phone: string };
  returnUrl: string;
  notifyUrl: string;
  expiresAt: Date;
};
export type PaymentState = {
  /** PENDING covers a failed attempt the buyer may still retry. FAILED means it can no longer be paid. */
  status: "PENDING" | "CAPTURED" | "FAILED";
  providerPaymentId?: string;
  amountMinor?: number;
  currency?: string;
  method?: string;
  failureReason?: string;
};
export type RefundInput = {
  refundId: string;
  providerOrderId: string;
  providerPaymentId: string;
  amountMinor: number;
  sellerShareMinor: number;
  payoutAccountId: string;
  note: string;
};
export type RefundState = { status: "PENDING" | "PROCESSED" | "FAILED"; providerRefundId?: string; failureReason?: string };

/** The only parts of a webhook we keep: contact and card details in the payload are dropped. */
export type GatewayEvent =
  | { kind: "payment"; providerOrderId: string; state: PaymentState }
  | { kind: "refund"; refundId?: string; state: RefundState };
export type VerifiedWebhook = { eventId: string; type: string; event: GatewayEvent | null };

/** One per provider. Every method that moves money must be safe to repeat with the same ids. */
export interface PaymentGateway {
  readonly provider: PaymentProvider;
  createOrder(input: CreateOrderInput): Promise<{ providerOrderId: string; session: string | null }>;
  fetchPayment(providerOrderId: string): Promise<PaymentState>;
  createRefund(input: RefundInput): Promise<RefundState>;
  /** Null when the provider has never seen this refund. */
  fetchRefund(input: Pick<RefundInput, "refundId" | "providerOrderId" | "providerPaymentId">): Promise<RefundState | null>;
  /** Throws WebhookSignatureError unless the raw body was signed by the provider. */
  verifyWebhook(rawBody: string, headers: Headers): VerifiedWebhook;
}

export class WebhookSignatureError extends Error {}

export class GatewayError extends Error {
  constructor(readonly provider: PaymentProvider, readonly status: number | null, message: string) {
    super(message);
    this.name = "GatewayError";
  }
  /** True when the provider understood and refused, so repeating the call is pointless. */
  get rejected() {
    return this.status !== null && this.status >= 400 && this.status < 500 && ![401, 403, 404, 408, 409, 429].includes(this.status);
  }
}

export async function gatewayFetch<T>(provider: PaymentProvider, url: string, init: RequestInit): Promise<T> {
  let res: Response;
  try {
    res = await fetch(url, { ...init, cache: "no-store", signal: AbortSignal.timeout(12_000) });
  } catch (error) {
    throw new GatewayError(provider, null, `No response from the payment provider (${(error as Error).name})`);
  }
  const body = (await res.json().catch(() => null)) as Record<string, unknown> | null;
  if (!res.ok || body === null) {
    const detail = (body?.error as { description?: string } | undefined)?.description ?? (body?.message as string | undefined);
    throw new GatewayError(provider, res.status, detail ?? `Provider responded ${res.status}`);
  }
  return body as T;
}
