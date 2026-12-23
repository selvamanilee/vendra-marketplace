import type { Metadata } from "next";
import { SearchForm } from "@/components/admin/search-form";
import { Empty, PageHeader, Pagination, Table } from "@/components/ui/display";
import { formatDateTime } from "@/lib/format";
import { first, type SearchParams } from "@/lib/load";
import { pageSchema } from "@/lib/pagination";
import { requirePage } from "@/lib/session";
import { searchAudit } from "@/modules/audit/service";
export const metadata: Metadata = { title: "Audit log" };
export default async function Page({ searchParams }: { searchParams: SearchParams }) {
  const [actor, sp] = [await requirePage("/admin/audit", "admin:audit"), await first(searchParams)];
  const filter = { action: sp.action || undefined, entityId: sp.entityId || undefined };
  const list = await searchAudit(actor, { ...pageSchema.parse({ ...sp, pageSize: 50 }), ...filter });
  return (
    <>
      <PageHeader title="Audit log" intro="Entries cannot be changed or deleted."><SearchForm base="/admin/audit" name="action" value={sp.action} label="Action starts with, e.g. payment" /><SearchForm base="/admin/audit" name="entityId" value={sp.entityId} label="Record ID" /></PageHeader>
      {list.items.length ? <Table label="Audit log" head={["When", "Who", "Action", "Record", "Details"]}>{list.items.map((r) => <tr key={r.id} className="text-[0.95rem]"><td className="whitespace-nowrap">{formatDateTime(r.createdAt)}</td><td>{r.actorName}</td><td>{r.action}</td><td>{r.entityType}<span className="block break-all text-muted">{r.entityId}</span></td><td className="max-w-xs break-words text-muted">{Object.entries(r.metadata as Record<string, unknown>).filter(([, v]) => v !== null).map(([k, v]) => `${k}: ${typeof v === "object" ? JSON.stringify(v) : String(v)}`).join(", ")}</td></tr>)}</Table> : <Empty title="No entries match" />}
      <Pagination page={list.page} pages={list.pages} base="/admin/audit" params={{ action: sp.action, entityId: sp.entityId }} />
    </>
  );
}
