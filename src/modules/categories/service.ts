import "server-only";
import type { z } from "zod";
import { db, isUniqueViolation } from "@/lib/db";
import { conflict, invalid, notFound } from "@/lib/errors";
import { audit } from "@/modules/audit/service";
import { assertCan, type Actor } from "@/modules/identity/domain";
import { breaksTree } from "./domain";
import { parseAttributes, type categorySchema } from "./schemas";

export type CategoryNode = {
  id: string; slug: string; name: string; icon: string; description: string | null;
  attributes: ReturnType<typeof parseAttributes>; children: CategoryNode[];
};

/** Active categories as a two-level tree. Children inherit the attributes of their parent. */
export async function getCategoryTree(): Promise<CategoryNode[]> {
  const rows = await db.category.findMany({ where: { isActive: true }, orderBy: [{ position: "asc" }, { name: "asc" }] });
  const node = (r: (typeof rows)[number], inherited: CategoryNode["attributes"] = []): CategoryNode => {
    const own = parseAttributes(r.attributes);
    const attributes = [...inherited.filter((a) => !own.some((o) => o.key === a.key)), ...own];
    return { id: r.id, slug: r.slug, name: r.name, icon: r.icon, description: r.description, attributes, children: rows.filter((c) => c.parentId === r.id).map((c) => node(c, attributes)) };
  };
  return rows.filter((r) => !r.parentId).map((r) => node(r));
}

export function findCategory(tree: CategoryNode[], match: (c: CategoryNode) => boolean): { node: CategoryNode; parent: CategoryNode | null } | null {
  for (const top of tree) {
    if (match(top)) return { node: top, parent: null };
    const child = top.children.find(match);
    if (child) return { node: child, parent: top };
  }
  return null;
}

export async function getCategoryCounts(): Promise<Record<string, number>> {
  const rows = await db.$queryRaw<{ id: string; n: number }[]>`
    SELECT coalesce(c."parentId", c."id") AS id, count(*)::int AS n FROM "Listing" l JOIN "Category" c ON c."id" = l."categoryId"
    WHERE l."status" = 'ACTIVE' GROUP BY 1`;
  return Object.fromEntries(rows.map((r) => [r.id, r.n]));
}

export async function listCategoriesForAdmin(actor: Actor) {
  assertCan(actor, "admin:catalogue");
  const rows = await db.category.findMany({ orderBy: [{ position: "asc" }, { name: "asc" }], include: { _count: { select: { listings: true } } } });
  return rows.map((r) => ({ ...r, attributes: parseAttributes(r.attributes) }));
}

export async function saveCategory(actor: Actor, id: string | null, input: z.output<typeof categorySchema>) {
  assertCan(actor, "admin:catalogue");
  const rows = await db.category.findMany({ select: { id: true, parentId: true } });
  if (id && !rows.some((r) => r.id === id)) throw notFound("Category");
  if (breaksTree(id, input.parentId, rows)) throw invalid("Categories can be two levels deep.", { parentId: "Choose a top-level category" });
  try {
    return await db.$transaction(async (tx) => {
      const row = id ? await tx.category.update({ where: { id }, data: input }) : await tx.category.create({ data: input });
      await audit({ actorId: actor.id, action: id ? "category.updated" : "category.created", entityType: "Category", entityId: row.id, metadata: { name: row.name, isActive: row.isActive } }, tx);
      return row;
    });
  } catch (error) {
    if (isUniqueViolation(error)) throw invalid("This web address is taken.", { slug: "Another category uses this" });
    throw error;
  }
}

export async function deleteCategory(actor: Actor, id: string) {
  assertCan(actor, "admin:catalogue");
  const used = await db.category.findUnique({ where: { id }, include: { _count: { select: { listings: true, children: true } } } });
  if (!used) throw notFound("Category");
  if (used._count.listings || used._count.children) throw conflict("This category has listings or subcategories. Hide it instead.");
  await db.category.delete({ where: { id } });
  await audit({ actorId: actor.id, action: "category.deleted", entityType: "Category", entityId: id, metadata: { name: used.name } });
  return { deleted: true };
}
