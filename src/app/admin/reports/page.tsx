import type { Metadata } from "next";
import Link from "next/link";
import { ReportActions } from "@/components/admin/forms";
import { ActionButton } from "@/components/ui/action";
import { Empty, FilterTabs, PageHeader, Pagination, Status } from "@/components/ui/display";
import { REASON_LABELS } from "@/config/labels";
import { CaseStatus } from "@/generated/prisma/enums";
import { humanize, pluralize, timeAgo } from "@/lib/format";
import { first, oneOf, type SearchParams } from "@/lib/load";
import { pageSchema } from "@/lib/pagination";
import { requirePage } from "@/lib/session";
import { can } from "@/modules/identity/domain";
import { listReports } from "@/modules/reports/service";
export const metadata: Metadata = { title: "Reports" };
export default async function Page({ searchParams }: { searchParams: SearchParams }) {
  const [actor, sp] = [await requirePage("/admin/reports", "admin:cases"), await first(searchParams)];
  const status = sp.status === "ALL" ? undefined : (oneOf(sp.status, CaseStatus) ?? "OPEN");
  const list = await listReports(actor, { ...pageSchema.parse(sp), status });
  const linked = (href: string | null) => href && (!href.startsWith("/admin/users") || can(actor, "admin:users"));
  return (
    <>
      <PageHeader title="Reports" />
      <FilterTabs base="/admin/reports" current={status ?? "ALL"} options={[...Object.values(CaseStatus).map((s) => ({ value: s, label: humanize(s) })), { value: "ALL", label: "All" }]} />
      {list.items.length ? <ul className="grid gap-4">{list.items.map((r) => (
        <li key={r.id} className="rounded-xl border border-line bg-surface p-5">
          <div className="flex flex-wrap items-center justify-between gap-2"><h2 className="text-lg">{REASON_LABELS[r.reason]}</h2><Status value={r.status} /></div>
          <p>{humanize(r.target)}: {linked(r.subject?.href ?? null) ? <Link href={r.subject!.href!} className="text-link underline">{r.subject!.label}</Link> : (r.subject?.label ?? "No longer exists")}</p>
          {r.subject?.detail && r.target !== "LISTING" && <blockquote className="mt-2 border-l-3 border-line pl-3 text-muted">{r.subject.detail}</blockquote>}
          {r.details && <p className="mt-2">“{r.details}”</p>}
          <p className="mt-1 text-[0.95rem] text-muted">By {r.reporter.name}, {timeAgo(r.createdAt)}{r.similar > 0 && `. ${pluralize(r.similar, "other report")} on this.`}</p>
          {r.resolution && <p className="mt-2 text-muted">Decision: {r.resolution}</p>}
          {(r.status === "OPEN" || r.status === "IN_REVIEW") && <div className="mt-4 flex flex-wrap gap-2"><ReportActions id={r.id} />{r.target === "REVIEW" && r.subject && <ActionButton size="sm" variant="danger" path={`/admin/reviews/${r.targetId}`} body={{ hidden: true }} success="Review hidden">Hide review</ActionButton>}{r.status === "OPEN" && <ActionButton size="sm" variant="quiet" path={`/admin/reports/${r.id}`} body={{ status: "IN_REVIEW" }} success="Marked as in review">Start review</ActionButton>}</div>}
        </li>
      ))}</ul> : <Empty title="No reports here">Reports from members show up in this list.</Empty>}
      <Pagination page={list.page} pages={list.pages} base="/admin/reports" params={{ status: status ?? "ALL" }} />
    </>
  );
}
