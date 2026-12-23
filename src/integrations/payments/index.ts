import "server-only";
import { env, localDriversAllowed } from "@/config/env";
import type { PaymentProvider } from "@/generated/prisma/enums";
import { unavailable } from "@/lib/errors";
import { cashfree } from "./cashfree";
import { razorpay } from "./razorpay";
import type { PaymentGateway } from "./types";

export * from "./types";

function build(provider: PaymentProvider): PaymentGateway | null {
  const e = env();
  const baseUrl = localDriversAllowed() ? e.PAYMENTS_TEST_BASE_URL : undefined;
  if (provider === "RAZORPAY") {
    return e.RAZORPAY_KEY_ID && e.RAZORPAY_KEY_SECRET && e.RAZORPAY_WEBHOOK_SECRET
      ? razorpay({ keyId: e.RAZORPAY_KEY_ID, keySecret: e.RAZORPAY_KEY_SECRET, webhookSecret: e.RAZORPAY_WEBHOOK_SECRET, baseUrl }) : null;
  }
  return e.CASHFREE_APP_ID && e.CASHFREE_SECRET_KEY ? cashfree({ appId: e.CASHFREE_APP_ID, secretKey: e.CASHFREE_SECRET_KEY, mode: e.CASHFREE_ENV, baseUrl }) : null;
}

/** Providers with a complete set of credentials. */
export const enabledProviders = (): PaymentProvider[] => (["RAZORPAY", "CASHFREE"] as const).filter((p) => build(p) !== null);

export function gatewayFor(provider: PaymentProvider): PaymentGateway {
  const gateway = build(provider);
  if (!gateway) throw unavailable("Online payment is not available right now.");
  return gateway;
}

/** Values the browser needs to open the provider's checkout. Public by design. */
export const checkoutConfig = () => ({ razorpayKeyId: env().RAZORPAY_KEY_ID ?? null, cashfreeMode: env().CASHFREE_ENV });
