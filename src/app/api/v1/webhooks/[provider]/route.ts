import { NextResponse, type NextRequest } from "next/server";
import type { PaymentProvider } from "@/generated/prisma/enums";
import { invalid, notFound } from "@/lib/errors";
import { failure } from "@/lib/http";
import { receiveWebhook } from "@/modules/payments/service";

const PROVIDERS: Record<string, PaymentProvider> = { razorpay: "RAZORPAY", cashfree: "CASHFREE" };

/** Authenticated by the provider's signature over the raw body, not by a session. */
export async function POST(req: NextRequest, { params }: { params: Promise<{ provider: string }> }) {
  try {
    const provider = PROVIDERS[(await params).provider];
    if (!provider) throw notFound("Provider");
    const raw = await req.text();
    if (raw.length > 256 * 1024) throw invalid("The payload is too large.");
    return NextResponse.json({ ok: true, data: await receiveWebhook(provider, raw, req.headers) });
  } catch (error) {
    return failure(error); // a non-2xx reply makes the provider retry
  }
}
