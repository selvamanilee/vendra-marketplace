import type { Metadata } from "next";
import { CategoryButton } from "@/components/admin/forms";
import { ActionButton } from "@/components/ui/action";
import { Badge, PageHeader, Table } from "@/components/ui/display";
import { requirePage } from "@/lib/session";
import { listCategoriesForAdmin } from "@/modules/categories/service";
export const metadata: Metadata = { title: "Categories" };
export default async function Page() {
  const rows = await listCategoriesForAdmin(await requirePage("/admin/categories", "admin:catalogue"));
  const top = rows.filter((r) => !r.parentId);
  const parents = top.map(({ id, name }) => ({ id, name }));
  const ordered = top.flatMap((t) => [t, ...rows.filter((r) => r.parentId === t.id)]);
  return (
    <>
      <PageHeader title="Categories" intro="Details set on a top-level category also apply to everything inside it."><CategoryButton parents={parents} /></PageHeader>
      <Table label="Categories" head={["Name", "Details", "Listings", ""]}>{ordered.map((c) => <tr key={c.id}><td className={c.parentId ? "!pl-10" : "font-semibold"}>{c.name} {!c.isActive && <Badge>Hidden</Badge>}</td><td className="text-muted">{c.attributes.map((a) => a.label).join(", ") || "None"}</td><td className="tabular">{c._count.listings}</td><td><div className="flex justify-end gap-2"><CategoryButton category={c} parents={parents} />{c._count.listings === 0 && !rows.some((r) => r.parentId === c.id) && <ActionButton size="sm" variant="danger" path={`/admin/categories/${c.id}`} method="DELETE" label={`Delete ${c.name}`} success="Category deleted" confirm={{ title: `Delete ${c.name}?`, body: "You cannot undo this.", action: "Delete category" }}>Delete</ActionButton>}</div></td></tr>)}</Table>
    </>
  );
}
