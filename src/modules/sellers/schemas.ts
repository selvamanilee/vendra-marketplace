import { z } from "zod";
import { findCity } from "@/config/locations";
import { PaymentProvider, SellerType } from "@/generated/prisma/enums";
import { emailSchema, optionalText, phoneSchema } from "@/modules/identity/schemas";

export const sellerProfileSchema = z.object({
  displayName: z.string().trim().min(3, "Use at least 3 characters").max(60),
  about: optionalText(600),
  type: z.enum(SellerType),
  legalName: optionalText(160),
  gstin: z.string().trim().toUpperCase().nullish().transform((v) => v || null)
    .pipe(z.string().regex(/^\d{2}[A-Z]{5}\d{4}[A-Z][A-Z\d]Z[A-Z\d]$/, "Enter a 15-character GSTIN").nullable()),
  businessAddress: optionalText(300),
  supportEmail: z.union([z.literal("").transform(() => null), z.null(), emailSchema]).optional().transform((v) => v ?? null),
  supportPhone: z.union([z.literal("").transform(() => null), z.null(), phoneSchema]).optional().transform((v) => v ?? null),
  city: z.string().refine((c) => Boolean(findCity(c)), "Choose a city from the list"),
}).superRefine((p, ctx) => {
  if (p.type !== "BUSINESS") return;
  // The e-commerce rules require these to be shown to buyers.
  for (const [key, label] of [["legalName", "registered business name"], ["businessAddress", "business address"], ["supportEmail", "support email"]] as const) {
    if (!p[key]) ctx.addIssue({ code: "custom", path: [key], message: `Businesses must show a ${label}` });
  }
});
export const onboardSellerSchema = z.intersection(sellerProfileSchema, z.object({ acceptAgreement: z.literal(true, "Accept the seller agreement to start selling") }));

export const payoutRequestSchema = z.object({ provider: z.enum(PaymentProvider), contactEmail: emailSchema });
export const payoutReviewSchema = z.discriminatedUnion("status", [
  z.object({ status: z.literal("ACTIVE"), providerAccountId: z.string().trim().regex(/^[A-Za-z0-9_-]{3,60}$/, "Paste the account ID from the provider dashboard"), note: optionalText(300) }),
  z.object({ status: z.enum(["REJECTED", "DISABLED"]), note: z.string().trim().min(5, "Tell the seller why").max(300) }),
]);
