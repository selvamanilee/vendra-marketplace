import "server-only";
import type { z } from "zod";
import type { CaseStatus, ReportTarget } from "@/generated/prisma/enums";
import { db, isUniqueViolation } from "@/lib/db";
import { conflict, notFound } from "@/lib/errors";
import { paged, window, type PageInput } from "@/lib/pagination";
import { audit } from "@/modules/audit/service";
import { assertCan, type Actor } from "@/modules/identity/domain";
import { notify } from "@/modules/notifications/service";
import type { reportSchema, resolveReportSchema } from "./schemas";

type Subject = { label: string; href: string | null; detail?: string };

async function describe(target: ReportTarget, id: string, reporterId?: string): Promise<Subject | null> {
  if (target === "LISTING") {
    const l = await db.listing.findUnique({ where: { id }, select: { title: true, slug: true, status: true } });
    return l && { label: l.title, href: `/l/${l.slug}`, detail: l.status };
  }
  if (target === "USER") {
    const u = await db.user.findUnique({ where: { id }, select: { name: true } });
    return u && { label: u.name, href: `/admin/users/${id}` };
  }
  if (target === "REVIEW") {
    const r = await db.review.findUnique({ where: { id }, select: { comment: true, rating: true, isHidden: true } });
    return r && { label: `${r.rating}-star review`, href: null, detail: r.comment ?? (r.isHidden ? "Hidden" : undefined) };
  }
  const m = await db.message.findFirst({ where: { id, ...(reporterId && { conversation: { OR: [{ buyerId: reporterId }, { sellerId: reporterId }] } }) }, select: { body: true, senderId: true } });
  return m && { label: "Message", href: `/admin/users/${m.senderId}`, detail: m.body };
}

export async function fileReport(actor: Actor, input: z.output<typeof reportSchema>) {
  if (!(await describe(input.target, input.targetId, actor.id))) throw notFound("The item you are reporting");
  try {
    const report = await db.report.create({ data: { ...input, reporterId: actor.id } });
    await audit({ actorId: actor.id, action: "report.filed", entityType: "Report", entityId: report.id, metadata: { target: input.target, targetId: input.targetId, reason: input.reason } });
    return { id: report.id };
  } catch (error) {
    if (isUniqueViolation(error)) throw conflict("You already reported this. Our team is looking into it.");
    throw error;
  }
}

export async function listReports(actor: Actor, filter: PageInput & { status?: CaseStatus }) {
  assertCan(actor, "admin:cases");
  const where = filter.status ? { status: filter.status } : {};
  const [rows, total] = await Promise.all([
    db.report.findMany({ where, orderBy: { createdAt: filter.status === "OPEN" ? "asc" : "desc" }, ...window(filter), include: { reporter: { select: { name: true } } } }),
    db.report.count({ where }),
  ]);
  const items = await Promise.all(rows.map(async (r) => ({ ...r, subject: await describe(r.target, r.targetId), similar: await db.report.count({ where: { target: r.target, targetId: r.targetId, id: { not: r.id } } }) })));
  return paged(items, total, filter);
}

export async function resolveReport(actor: Actor, id: string, input: z.output<typeof resolveReportSchema>) {
  assertCan(actor, "admin:cases");
  const closing = input.status !== "IN_REVIEW";
  const { count } = await db.report.updateMany({ where: { id, status: { in: ["OPEN", "IN_REVIEW"] } }, data: { status: input.status, resolution: input.resolution, handledById: actor.id, ...(closing && { resolvedAt: new Date() }) } });
  if (!count) throw conflict("This report is already closed.");
  await audit({ actorId: actor.id, action: `report.${input.status.toLowerCase()}`, entityType: "Report", entityId: id, metadata: { resolution: input.resolution } });
  if (closing) {
    const { reporterId } = await db.report.findUniqueOrThrow({ where: { id } });
    await notify({ userId: reporterId, type: "report", channel: "orders", title: "We reviewed your report", body: input.status === "RESOLVED" ? "Thank you. We took action on what you reported." : "We looked into it and found that it follows our rules.", href: "/account/reports" });
  }
  return { status: input.status };
}

export const listOwnReports = (actor: Actor) => db.report.findMany({ where: { reporterId: actor.id }, orderBy: { createdAt: "desc" }, take: 50, omit: { handledById: true, resolution: true } });
