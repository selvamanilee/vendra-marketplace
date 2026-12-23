import { z } from "zod";
import { priceSchema } from "@/modules/listings/schemas";

export const refundSchema = z.object({
  /** Rupees. Omit to refund everything that is left. */
  amount: z.union([z.literal("").transform(() => undefined), priceSchema]).optional(),
  reason: z.string().trim().min(5, "Give a reason of at least 5 characters").max(300),
});
