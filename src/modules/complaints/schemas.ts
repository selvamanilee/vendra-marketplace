import { z } from "zod";
import { ComplaintCategory } from "@/generated/prisma/enums";
import { emailSchema, nameSchema, optionalText } from "@/modules/identity/schemas";
export const complaintSchema = z.object({
  name: nameSchema, email: emailSchema, category: z.enum(ComplaintCategory, "Choose a category"),
  subject: z.string().trim().min(5, "Summarise the problem in a few words").max(140),
  description: z.string().trim().min(20, "Describe what happened in at least 20 characters").max(5000), orderNumber: optionalText(20),
});
export const complaintLookupSchema = z.object({ ticket: z.string().trim().toUpperCase().min(5).max(20), email: emailSchema });
export const complaintUpdateSchema = z.object({ body: z.string().trim().min(2, "Write a reply").max(5000), isInternal: z.boolean().default(false), status: z.enum(["IN_REVIEW", "RESOLVED", "DISMISSED"]).optional() });
export const complaintReplySchema = complaintLookupSchema.extend({ body: z.string().trim().min(2, "Write a reply").max(5000) });
