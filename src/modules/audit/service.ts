import "server-only";
import { db, type Tx } from "@/lib/db";
import type { Prisma } from "@/generated/prisma/client";
import { redact } from "@/lib/logger";
import { requestIpHash } from "@/lib/request-context";
import { assertCan, type Actor } from "@/modules/identity/domain";
import { paged, window, type PageInput } from "@/lib/pagination";

export type AuditEntry = {
  actorId: string | null;
  action: string;
  entityType: string;
  entityId?: string | null;
  metadata?: Record<string, unknown>;
};

/** Pass the transaction so that the entry commits or rolls back with the change it describes. */
export async function audit(entry: AuditEntry, tx: Tx = db): Promise<void> {
  await tx.auditLog.create({
    data: { ...entry, metadata: redact(entry.metadata ?? {}) as Prisma.InputJsonObject, ipHash: await requestIpHash() },
  });
}

export async function searchAudit(actor: Actor, filter: PageInput & { action?: string; entityId?: string; actorId?: string }) {
  assertCan(actor, "admin:audit");
  const where: Prisma.AuditLogWhereInput = {
    ...(filter.action && { action: { startsWith: filter.action } }),
    ...(filter.entityId && { entityId: filter.entityId }),
    ...(filter.actorId && { actorId: filter.actorId }),
  };
  const [rows, total] = await Promise.all([
    db.auditLog.findMany({ where, orderBy: { createdAt: "desc" }, ...window(filter) }),
    db.auditLog.count({ where }),
  ]);
  const ids = [...new Set(rows.flatMap((r) => r.actorId ?? []))];
  const actors = new Map((await db.user.findMany({ where: { id: { in: ids } }, select: { id: true, name: true } })).map((u) => [u.id, u.name]));
  return paged(rows.map((r) => ({ ...r, actorName: r.actorId ? (actors.get(r.actorId) ?? "Unknown user") : "System" })), total, filter);
}
