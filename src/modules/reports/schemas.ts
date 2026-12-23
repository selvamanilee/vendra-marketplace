import { z } from "zod";
import { ReportReason, ReportTarget } from "@/generated/prisma/enums";
import { optionalText } from "@/modules/identity/schemas";
export const reportSchema = z.object({ target: z.enum(ReportTarget), targetId: z.string().min(1).max(60), reason: z.enum(ReportReason, "Choose a reason"), details: optionalText(1000) });
export const resolveReportSchema = z.object({ status: z.enum(["IN_REVIEW", "RESOLVED", "DISMISSED"]), resolution: optionalText(1000) })
  .refine((r) => r.status === "IN_REVIEW" || r.resolution, { message: "Write what you decided", path: ["resolution"] });
