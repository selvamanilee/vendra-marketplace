import { z } from "zod";
import { Fulfilment, PaymentMethod } from "@/generated/prisma/enums";
import { optionalText } from "@/modules/identity/schemas";
import { priceSchema } from "@/modules/listings/schemas";

export const purchaseRequestSchema = z.object({
  listingId: z.string().min(1),
  /** Price per unit, in rupees. */
  offer: priceSchema,
  quantity: z.coerce.number().int().min(1).max(999).default(1),
  paymentMethod: z.enum(PaymentMethod),
  fulfilment: z.enum(Fulfilment),
  addressId: z.string().nullish().transform((v) => v || null),
  note: optionalText(500),
}).refine((r) => r.fulfilment === "MEETUP" || r.addressId, { message: "Choose a delivery address", path: ["addressId"] });
export const respondSchema = z.object({ accept: z.boolean(), note: optionalText(300) });
