import { z } from "zod";
import { PolicyType } from "@/generated/prisma/enums";

export const policyDraftSchema = z.object({
  type: z.enum(PolicyType),
  title: z.string().trim().min(3).max(160),
  body: z.string().trim().min(50, "A policy needs at least 50 characters").max(100_000),
  changeNote: z.string().trim().max(500).nullish().transform((v) => v || null),
  requiresConsent: z.boolean().default(false),
});
export const policyUpdateSchema = policyDraftSchema.omit({ type: true });
export const policyActionSchema = z.object({ action: z.enum(["publish", "mark-reviewed", "delete-draft"]) });
export const consentSchema = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("POLICY"), policyIds: z.array(z.string()).min(1).max(20) }),
  z.object({ kind: z.literal("MARKETING_EMAIL"), granted: z.boolean() }),
]);
