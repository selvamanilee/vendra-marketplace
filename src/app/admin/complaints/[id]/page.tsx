import type { Metadata } from "next";
import { ComplaintReply } from "@/components/admin/forms";
import { Badge, Facts, PageHeader, Panel, Status } from "@/components/ui/display";
import { COMPLAINT_LABELS } from "@/config/labels";
import { formatDate, formatDateTime } from "@/lib/format";
import { load } from "@/lib/load";
import { requirePage } from "@/lib/session";
import { getComplaint } from "@/modules/complaints/service";
export const metadata: Metadata = { title: "Complaint" };
export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const c = await load(getComplaint(await requirePage(`/admin/complaints/${id}`, "admin:cases"), id));
  return (
    <>
      <PageHeader title={c.subject} intro={<Status value={c.status} />} />
      <div className="grid gap-6">
        <Panel><Facts items={[["Ticket", c.ticket], ["About", COMPLAINT_LABELS[c.category]], ["From", c.name], ["Email", c.email], ["Order", c.orderNumber], ["Filed", formatDateTime(c.createdAt)], ["First reply by", formatDateTime(c.acknowledgeBy)], ["Resolve by", formatDate(c.resolveBy)]]} /><p className="mt-5 max-w-[68ch] break-words whitespace-pre-line">{c.description}</p></Panel>
        {c.updates.length > 0 && <Panel title="History"><ol className="grid gap-4">{c.updates.map((u) => <li key={u.id} className="border-l-3 border-line pl-4"><p className="flex flex-wrap items-center gap-2 text-[0.95rem] text-muted">{u.authorId && u.authorId !== c.userId ? "Staff" : c.name}, {formatDateTime(u.createdAt)}{u.isInternal && <Badge>Internal note</Badge>}</p><p className="whitespace-pre-line">{u.body}</p></li>)}</ol></Panel>}
        {(c.status === "OPEN" || c.status === "IN_REVIEW") && <Panel title="Answer"><ComplaintReply id={c.id} /></Panel>}
      </div>
    </>
  );
}
