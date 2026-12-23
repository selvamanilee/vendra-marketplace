import type { Metadata } from "next";
import { LinkButton } from "@/components/ui/button";
import { Empty, PageHeader, Status } from "@/components/ui/display";
import { REASON_LABELS } from "@/config/labels";
import { formatDate, humanize } from "@/lib/format";
import { requirePage } from "@/lib/session";
import { listOwnComplaints } from "@/modules/complaints/service";
import { listOwnReports } from "@/modules/reports/service";
export const metadata: Metadata = { title: "Reports and complaints" };
export default async function Page() {
  const actor = await requirePage("/account/reports");
  const [complaints, reports] = await Promise.all([listOwnComplaints(actor), listOwnReports(actor)]);
  return (
    <>
      <PageHeader title="Reports and complaints"><LinkButton href="/help/complaint">File a complaint</LinkButton></PageHeader>
      <h2 className="mb-3 text-xl">Complaints</h2>
      {complaints.length ? <ul className="grid gap-3">{complaints.map((c) => <li key={c.ticket} className="rounded-xl border border-line bg-surface p-5"><div className="flex flex-wrap items-center justify-between gap-2"><span className="font-semibold">{c.subject}</span><Status value={c.status} /></div><p className="mt-1 text-muted">Ticket {c.ticket}, filed {formatDate(c.createdAt)}, target {formatDate(c.resolveBy)}</p>{c.updates.at(-1) && <p className="mt-2 whitespace-pre-line">{c.updates.at(-1)!.body}</p>}</li>)}</ul> : <Empty title="No complaints">Use this for problems we need to look into, such as a refund or a member’s behaviour.</Empty>}
      <h2 className="mt-9 mb-3 text-xl">Reports</h2>
      {reports.length ? <ul className="grid gap-2">{reports.map((r) => <li key={r.id} className="flex flex-wrap items-center justify-between gap-2 border-b border-line py-2.5"><span>{humanize(r.target)}: {REASON_LABELS[r.reason]} <span className="text-muted">{formatDate(r.createdAt)}</span></span><Status value={r.status} /></li>)}</ul> : <p className="text-muted">You have not reported anything.</p>}
    </>
  );
}
