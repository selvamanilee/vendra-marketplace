import { z } from "zod";
import { market } from "@/config/brand";
import { states } from "@/config/locations";
import { nameSchema, optionalText, phoneSchema } from "@/modules/identity/schemas";

export const addressSchema = z.object({
  label: z.string().trim().min(1, "Name this address, for example Home").max(30),
  recipient: nameSchema,
  phone: phoneSchema,
  line1: z.string().trim().min(5, "Enter the house number and street").max(120),
  line2: optionalText(120),
  city: z.string().trim().min(2, "Enter the city").max(60),
  state: z.string().refine((s) => states.includes(s), "Choose a state"),
  pincode: z.string().trim().regex(market.postcodePattern, "Enter a 6-digit PIN code"),
  isDefault: z.boolean().default(false),
});
