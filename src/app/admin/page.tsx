import type { Metadata } from "next";
import { BarList, StatTile, TimeChart } from "@/components/ui/charts";
import { FilterTabs, Notice, PageHeader, Panel } from "@/components/ui/display";
import { pluralize } from "@/lib/format";
import { first, type SearchParams } from "@/lib/load";
import { formatMoney } from "@/lib/money";
import { requirePage } from "@/lib/session";
import { getAdminAnalytics, getAdminQueues } from "@/modules/analytics/service";
import { can } from "@/modules/identity/domain";
export const metadata: Metadata = { title: "Administration" };
export default async function Page({ searchParams }: { searchParams: SearchParams }) {
  const actor = await requirePage("/admin", "admin:portal");
  const { days: raw } = await first(searchParams);
  const days = raw === "7" || raw === "90" ? Number(raw) : 30;
  const [q, a] = await Promise.all([getAdminQueues(actor), getAdminAnalytics(actor, days)]);
  return (
    <>
      <PageHeader title="Overview" />
      {q.overdue > 0 && <Notice tone="danger" className="mb-6">{pluralize(q.overdue, "complaint")} past the promised date. Handle these first.</Notice>}
      <h2 className="mb-3 text-xl">Waiting for a decision</h2>
      <div className="grid grid-cols-2 gap-4 xl:grid-cols-4"><StatTile label="Listings to review" value={q.moderation} href="/admin/moderation?status=PENDING_REVIEW" /><StatTile label="Open reports" value={q.reports} href="/admin/reports?status=OPEN" /><StatTile label="Open complaints" value={q.complaints} href="/admin/complaints" />{can(actor, "admin:payments") && <StatTile label="Payment problems" value={q.refunds + q.mismatched} href="/admin/payments" />}</div>
      {a && <>
        <div className="mt-9 mb-3 flex flex-wrap items-baseline justify-between"><h2 className="text-xl">Marketplace</h2></div>
        <FilterTabs base="/admin" param="days" current={String(days)} options={[{ value: "7", label: "7 days" }, { value: "30", label: "30 days" }, { value: "90", label: "90 days" }]} />
        <div className="grid grid-cols-2 gap-4 xl:grid-cols-4"><StatTile label="Sales value" value={a.volumeMinor} kind="money" change={a.volumeChange} /><StatTile label="Orders" value={a.orders} note={`${formatMoney(a.onlineMinor)} paid online`} /><StatTile label="Platform fees" value={a.feesMinor} kind="money" /><StatTile label="Active listings" value={a.active} note={`${pluralize(a.sellers, "seller")}, ${pluralize(a.users, "member")}`} /></div>
        <div className="mt-6 grid gap-6 xl:grid-cols-2"><Panel><TimeChart key={`v${days}`} title="Sales value" data={a.volume} kind="money" /></Panel><Panel><TimeChart key={`s${days}`} title="New members" data={a.signups} /></Panel></div>
        {a.categories.length > 0 && <Panel className="mt-6"><BarList title="Active listings by category" data={a.categories} /></Panel>}
      </>}
    </>
  );
}
