import "server-only";
import type { z } from "zod";
import { brand } from "@/config/brand";
import { db, type Tx } from "@/lib/db";
import { conflict, invalid, notFound } from "@/lib/errors";
import { requestIpHash, requestUserAgent } from "@/lib/request-context";
import type { PolicyType, Role } from "@/generated/prisma/enums";
import { audit } from "@/modules/audit/service";
import { assertCan, type Actor } from "@/modules/identity/domain";
import { getSetting } from "@/modules/settings/service";
import { outstanding } from "./domain";
import type { consentSchema, policyDraftSchema, policyUpdateSchema } from "./schemas";

export const getPublishedPolicies = () =>
  db.policyDocument.findMany({
    where: { status: "PUBLISHED" },
    select: { id: true, type: true, title: true, version: true, requiresConsent: true, publishedAt: true, changeNote: true },
    orderBy: { type: "asc" },
  });

export const getPublishedPolicy = (type: PolicyType) => db.policyDocument.findFirst({ where: { type, status: "PUBLISHED" } });

export const getPolicyHistory = (type: PolicyType) =>
  db.policyDocument.findMany({
    where: { type, status: { in: ["PUBLISHED", "ARCHIVED"] } },
    select: { id: true, version: true, publishedAt: true, changeNote: true, status: true },
    orderBy: { version: "desc" },
  });

export async function pendingConsents(userId: string, roles: Role[]) {
  const published = await db.policyDocument.findMany({
    where: { status: "PUBLISHED", requiresConsent: true },
    select: { id: true, type: true, title: true, version: true, requiresConsent: true, changeNote: true },
  });
  if (!published.length) return [];
  const records = await db.consentRecord.findMany({
    where: { userId, kind: "POLICY", granted: true, policyId: { in: published.map((p) => p.id) } },
    select: { policyId: true },
  });
  return outstanding(published, new Set(records.flatMap((r) => r.policyId ?? [])), roles);
}

/** Records acceptance of every policy that currently applies to the given roles. */
export async function acceptCurrentPolicies(userId: string, roles: Role[], source: string, tx: Tx = db) {
  const pending = await pendingConsentsIn(tx, userId, roles);
  const [ipHash, userAgent] = [await requestIpHash(), await requestUserAgent()];
  if (pending.length) {
    await tx.consentRecord.createMany({
      data: pending.map((p) => ({ userId, kind: "POLICY" as const, policyId: p.id, granted: true, source, ipHash, userAgent })),
    });
  }
}

async function pendingConsentsIn(tx: Tx, userId: string, roles: Role[]) {
  const [published, records] = [
    await tx.policyDocument.findMany({ where: { status: "PUBLISHED", requiresConsent: true }, select: { id: true, type: true, requiresConsent: true } }),
    await tx.consentRecord.findMany({ where: { userId, kind: "POLICY", granted: true }, select: { policyId: true } }),
  ];
  return outstanding(published, new Set(records.flatMap((r) => r.policyId ?? [])), roles);
}

export async function recordConsent(actor: Actor, input: z.output<typeof consentSchema>) {
  const base = { userId: actor.id, source: "account", ipHash: await requestIpHash(), userAgent: await requestUserAgent() };
  if (input.kind === "MARKETING_EMAIL") {
    await db.consentRecord.create({ data: { ...base, kind: "MARKETING_EMAIL", granted: input.granted } });
    return { pending: 0 };
  }
  const valid = await db.policyDocument.count({ where: { id: { in: input.policyIds }, status: "PUBLISHED" } });
  if (valid !== new Set(input.policyIds).size) throw invalid("One of these policies was updated. Reload the page to see the latest version.");
  await db.consentRecord.createMany({ data: input.policyIds.map((policyId) => ({ ...base, kind: "POLICY" as const, policyId, granted: true })) });
  return { pending: (await pendingConsents(actor.id, actor.roles)).length };
}

export async function getConsentState(userId: string) {
  const [marketing, history] = await Promise.all([
    db.consentRecord.findFirst({ where: { userId, kind: "MARKETING_EMAIL" }, orderBy: { createdAt: "desc" } }),
    db.consentRecord.findMany({
      where: { userId },
      orderBy: { createdAt: "desc" },
      take: 50,
      select: { id: true, kind: true, granted: true, createdAt: true, policy: { select: { title: true, version: true, type: true } } },
    }),
  ]);
  return { marketing: marketing?.granted ?? false, history };
}

// ── Administration ──────────────────────────────────────────────────

export async function listAllPolicies(actor: Actor) {
  assertCan(actor, "admin:policies");
  return db.policyDocument.findMany({ orderBy: [{ type: "asc" }, { version: "desc" }], include: { _count: { select: { consents: true } } } });
}

export async function getPolicyById(actor: Actor, id: string) {
  assertCan(actor, "admin:policies");
  const policy = await db.policyDocument.findUnique({ where: { id } });
  if (!policy) throw notFound("Policy");
  return policy;
}

export async function createPolicyDraft(actor: Actor, input: z.output<typeof policyDraftSchema>) {
  assertCan(actor, "admin:policies");
  return db.$transaction(async (tx) => {
    const latest = await tx.policyDocument.findFirst({ where: { type: input.type }, orderBy: { version: "desc" } });
    const policy = await tx.policyDocument.create({ data: { ...input, version: (latest?.version ?? 0) + 1, createdById: actor.id } });
    await audit({ actorId: actor.id, action: "policy.drafted", entityType: "PolicyDocument", entityId: policy.id, metadata: { type: input.type, version: policy.version } }, tx);
    return policy;
  });
}

export async function updatePolicyDraft(actor: Actor, id: string, input: z.output<typeof policyUpdateSchema>) {
  assertCan(actor, "admin:policies");
  // Published text is what people consented to, so it can never change in place.
  const { count } = await db.policyDocument.updateMany({ where: { id, status: "DRAFT" }, data: { ...input, legalReviewedAt: null } });
  if (!count) throw conflict("Only drafts can be edited. Create a new version instead.");
  await audit({ actorId: actor.id, action: "policy.edited", entityType: "PolicyDocument", entityId: id });
  return getPolicyById(actor, id);
}

export async function actOnPolicy(actor: Actor, id: string, action: "publish" | "mark-reviewed" | "delete-draft") {
  const policy = await getPolicyById(actor, id);
  await db.$transaction(async (tx) => {
    if (action === "mark-reviewed") {
      await tx.policyDocument.update({ where: { id }, data: { legalReviewedAt: new Date() } });
    } else {
      if (policy.status !== "DRAFT") throw conflict("This version is no longer a draft.");
      if (action === "delete-draft") {
        await tx.policyDocument.delete({ where: { id } });
      } else {
        await tx.policyDocument.updateMany({ where: { type: policy.type, status: "PUBLISHED" }, data: { status: "ARCHIVED" } });
        await tx.policyDocument.update({ where: { id }, data: { status: "PUBLISHED", publishedAt: new Date() } });
      }
    }
    await audit({ actorId: actor.id, action: `policy.${action}`, entityType: "PolicyDocument", entityId: id, metadata: { type: policy.type, version: policy.version } }, tx);
  });
  return { id };
}

/** Fills {{placeholders}} from settings, so contact details change in one place. Unset values say so. */
export async function renderPolicy(body: string): Promise<string> {
  const [grievance, business] = [await getSetting("grievance"), await getSetting("business")];
  const values: Record<string, string> = {
    brand: brand.name, supportEmail: brand.supportEmail, legalName: business.legalName, registeredAddress: business.registeredAddress,
    officerName: grievance.officerName, officerEmail: grievance.officerEmail, officerPhone: grievance.officerPhone, officerAddress: grievance.officeAddress,
    acknowledgeHours: String(grievance.acknowledgeHours), resolveDays: String(grievance.resolveDays),
  };
  return body.replace(/\{\{(\w+)\}\}/g, (all, key: string) => (key in values ? values[key] || "[to be published]" : all));
}
