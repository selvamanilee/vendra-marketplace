import { z } from "zod";
import { Fulfilment } from "@/generated/prisma/enums";
import { optionalText } from "@/modules/identity/schemas";

export const buyNowSchema = z.object({
  listingId: z.string().min(1),
  quantity: z.coerce.number().int().min(1).max(999).default(1),
  fulfilment: z.enum(Fulfilment),
  addressId: z.string().nullish().transform((v) => v || null),
}).refine((o) => o.fulfilment === "MEETUP" || o.addressId, { message: "Choose a delivery address", path: ["addressId"] });

export const orderActionSchema = z.object({ action: z.enum(["cancel", "dispatch", "complete", "mark-paid"]), note: optionalText(300) })
  .refine((o) => o.action !== "cancel" || (o.note?.length ?? 0) >= 5, { message: "Give a reason of at least 5 characters", path: ["note"] });
