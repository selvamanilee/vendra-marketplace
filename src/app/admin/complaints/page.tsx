import type { Metadata } from "next";
import Link from "next/link";
import { Badge, Empty, FilterTabs, Notice, PageHeader, Pagination, Status, Table } from "@/components/ui/display";
import { COMPLAINT_LABELS } from "@/config/labels";
import { CaseStatus } from "@/generated/prisma/enums";
import { formatDate, humanize, pluralize } from "@/lib/format";
import { first, oneOf, type SearchParams } from "@/lib/load";
import { pageSchema } from "@/lib/pagination";
import { requirePage } from "@/lib/session";
import { listComplaints } from "@/modules/complaints/service";
export const metadata: Metadata = { title: "Complaints" };
export default async function Page({ searchParams }: { searchParams: SearchParams }) {
  const [actor, sp] = [await requirePage("/admin/complaints", "admin:cases"), await first(searchParams)];
  const status = oneOf(sp.status, CaseStatus);
  const list = await listComplaints(actor, { ...pageSchema.parse(sp), status });
  const now = new Date();
  return (
    <>
      <PageHeader title="Complaints" />
      {list.overdue > 0 && <Notice tone="danger" className="mb-6">{pluralize(list.overdue, "complaint")} past a promised date.</Notice>}
      <FilterTabs base="/admin/complaints" current={status} options={[{ value: "", label: "All" }, ...Object.values(CaseStatus).map((s) => ({ value: s, label: humanize(s) }))]} />
      {list.items.length ? <Table label="Complaints" head={["Ticket", "About", "Status", "First reply by", "Resolve by"]}>{list.items.map((c) => { const open = c.status === "OPEN" || c.status === "IN_REVIEW"; return <tr key={c.id}><td><Link href={`/admin/complaints/${c.id}`} className="font-medium text-link underline">{c.ticket}</Link><span className="block text-[0.95rem] text-muted">{c.name}</span></td><td>{c.subject}<span className="block text-[0.95rem] text-muted">{COMPLAINT_LABELS[c.category]}</span></td><td><Status value={c.status} /></td><td className="whitespace-nowrap">{c.acknowledgedAt ? "Replied" : open && c.acknowledgeBy < now ? <Badge tone="danger">Late</Badge> : formatDate(c.acknowledgeBy)}</td><td className="whitespace-nowrap">{open && c.resolveBy < now ? <Badge tone="danger">Late</Badge> : formatDate(c.resolveBy)}</td></tr>; })}</Table> : <Empty title="No complaints here" />}
      <Pagination page={list.page} pages={list.pages} base="/admin/complaints" params={{ status }} />
    </>
  );
}
