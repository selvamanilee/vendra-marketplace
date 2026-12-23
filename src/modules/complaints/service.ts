import "server-only";
import type { z } from "zod";
import { appUrl } from "@/config/env";
import { background } from "@/lib/background";
import { readableCode } from "@/lib/crypto";
import { db } from "@/lib/db";
import { conflict, notFound } from "@/lib/errors";
import { formatDate } from "@/lib/format";
import { paged, window, type PageInput } from "@/lib/pagination";
import type { CaseStatus } from "@/generated/prisma/enums";
import { sendEmail } from "@/integrations/email";
import { audit } from "@/modules/audit/service";
import { assertCan, type Actor } from "@/modules/identity/domain";
import { getSetting } from "@/modules/settings/service";
import type { complaintLookupSchema, complaintReplySchema, complaintSchema, complaintUpdateSchema } from "./schemas";

/** Anyone may complain, member or not. The deadlines are fixed when the ticket is opened. */
export async function fileComplaint(actor: Actor | null, input: z.output<typeof complaintSchema>) {
  const policy = await getSetting("grievance");
  const now = Date.now();
  const complaint = await db.complaint.create({
    data: { ...input, ...(actor && { email: actor.email }), userId: actor?.id, ticket: readableCode("GR"), acknowledgeBy: new Date(now + policy.acknowledgeHours * 3600_000), resolveBy: new Date(now + policy.resolveDays * 86_400_000) },
  });
  await audit({ actorId: actor?.id ?? null, action: "complaint.filed", entityType: "Complaint", entityId: complaint.id, metadata: { ticket: complaint.ticket, category: input.category } });
  await background("complaint receipt", () => sendEmail({
    to: complaint.email, subject: `We received your complaint ${complaint.ticket}`, heading: `Your ticket number is ${complaint.ticket}`,
    paragraphs: [`Hello ${complaint.name},`, `We have your complaint about “${complaint.subject}”. We aim to resolve it by ${formatDate(complaint.resolveBy)}.`],
    action: { label: "Track this complaint", url: appUrl("/help/track") },
  }));
  return { ticket: complaint.ticket, resolveBy: complaint.resolveBy };
}

const visible = { updates: { where: { isInternal: false }, orderBy: { createdAt: "asc" as const }, select: { id: true, body: true, createdAt: true, authorId: true } } };
const publicView = (c: { userId: string | null; updates: { id: string; body: string; createdAt: Date; authorId: string | null }[] } & Record<"ticket" | "subject" | "description" | "status", string> & { createdAt: Date; resolveBy: Date; resolution: string | null }) => ({
  ticket: c.ticket, subject: c.subject, description: c.description, status: c.status as CaseStatus, createdAt: c.createdAt, resolveBy: c.resolveBy, resolution: c.resolution,
  updates: c.updates.map((u) => ({ id: u.id, body: u.body, createdAt: u.createdAt, fromTeam: u.authorId !== null && u.authorId !== c.userId })),
});

/** Ticket and email must both match, so ticket numbers alone reveal nothing. */
export async function trackComplaint(input: z.output<typeof complaintLookupSchema>) {
  const c = await db.complaint.findFirst({ where: { ticket: input.ticket, email: input.email }, include: visible });
  if (!c) throw notFound("A complaint with this ticket number and email");
  return publicView(c);
}

export async function replyToComplaint(input: z.output<typeof complaintReplySchema>) {
  const c = await db.complaint.findFirst({ where: { ticket: input.ticket, email: input.email } });
  if (!c) throw notFound("A complaint with this ticket number and email");
  if (["RESOLVED", "DISMISSED"].includes(c.status)) throw conflict("This complaint is closed. Open a new one if the problem continues.");
  await db.complaintUpdate.create({ data: { complaintId: c.id, authorId: c.userId, body: input.body } });
  return trackComplaint(input);
}

export const listOwnComplaints = async (actor: Actor) =>
  (await db.complaint.findMany({ where: { userId: actor.id }, orderBy: { createdAt: "desc" }, take: 50, include: visible })).map(publicView);

export async function listComplaints(actor: Actor, filter: PageInput & { status?: CaseStatus }) {
  assertCan(actor, "admin:cases");
  const where = filter.status ? { status: filter.status } : {};
  const [items, total, overdue] = await Promise.all([
    db.complaint.findMany({ where, orderBy: { resolveBy: "asc" }, ...window(filter) }),
    db.complaint.count({ where }),
    db.complaint.count({ where: { status: { in: ["OPEN", "IN_REVIEW"] }, OR: [{ resolveBy: { lt: new Date() } }, { acknowledgedAt: null, acknowledgeBy: { lt: new Date() } }] } }),
  ]);
  return { ...paged(items, total, filter), overdue };
}

export async function getComplaint(actor: Actor, id: string) {
  assertCan(actor, "admin:cases");
  const c = await db.complaint.findUnique({ where: { id }, include: { updates: { orderBy: { createdAt: "asc" } } } });
  if (!c) throw notFound("Complaint");
  return c;
}

/** The first public reply counts as the acknowledgement. */
export async function updateComplaint(actor: Actor, id: string, input: z.output<typeof complaintUpdateSchema>) {
  const c = await getComplaint(actor, id);
  if (["RESOLVED", "DISMISSED"].includes(c.status)) throw conflict("This complaint is already closed.");
  const closing = !input.isInternal && (input.status === "RESOLVED" || input.status === "DISMISSED");
  await db.$transaction(async (tx) => {
    await tx.complaintUpdate.create({ data: { complaintId: id, authorId: actor.id, body: input.body, isInternal: input.isInternal } });
    await tx.complaint.update({
      where: { id },
      data: {
        handledById: actor.id, status: closing ? input.status : "IN_REVIEW",
        ...(!input.isInternal && !c.acknowledgedAt && { acknowledgedAt: new Date() }), ...(closing && { resolvedAt: new Date(), resolution: input.body }),
      },
    });
    await audit({ actorId: actor.id, action: closing ? `complaint.${input.status!.toLowerCase()}` : "complaint.updated", entityType: "Complaint", entityId: id, metadata: { internal: input.isInternal } }, tx);
  });
  if (!input.isInternal) {
    await background("complaint reply", () => sendEmail({
      to: c.email, subject: `Update on your complaint ${c.ticket}`, heading: closing ? "Your complaint is closed" : "We replied to your complaint", paragraphs: [`Hello ${c.name},`, input.body], action: { label: "View the complaint", url: appUrl("/help/track") },
    }));
  }
  return { id };
}
