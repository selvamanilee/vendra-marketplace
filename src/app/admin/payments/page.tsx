import type { Metadata } from "next";
import Link from "next/link";
import { ActionButton } from "@/components/ui/action";
import { Empty, FilterTabs, Notice, PageHeader, Pagination, Status, statusLabel, Table } from "@/components/ui/display";
import { PROVIDER_LABELS } from "@/config/labels";
import { PaymentStatus } from "@/generated/prisma/enums";
import { formatDateTime, humanize, pluralize } from "@/lib/format";
import { first, oneOf, type SearchParams } from "@/lib/load";
import { formatMoney } from "@/lib/money";
import { pageSchema } from "@/lib/pagination";
import { requirePage } from "@/lib/session";
import { getPaymentHealth, listPayments, listRefunds } from "@/modules/payments/service";
export const metadata: Metadata = { title: "Payments" };
export default async function Page({ searchParams }: { searchParams: SearchParams }) {
  const [actor, sp] = [await requirePage("/admin/payments", "admin:payments"), await first(searchParams)];
  const status = oneOf(sp.status, PaymentStatus);
  const [payments, refunds, health] = await Promise.all([listPayments(actor, { ...pageSchema.parse(sp), status }), listRefunds(actor, ["FAILED", "REQUESTED", "PENDING"]), getPaymentHealth(actor)]);
  return (
    <>
      <PageHeader title="Payments"><ActionButton path="/admin/payments/reconcile" success="Reconciliation finished">Reconcile now</ActionButton></PageHeader>
      {health.unprocessed > 0 && <Notice tone="warn" className="mb-6">{pluralize(health.unprocessed, "webhook")} not processed yet. Reconcile to retry.</Notice>}
      {health.mismatched.length > 0 && <section className="mb-9"><h2 className="mb-3 text-xl">Amounts that do not match</h2><Table label="Mismatched payments" head={["Order", "Problem", "Decision"]}>{health.mismatched.map((p) => <tr key={p.id}><td><Link href={`/admin/orders/${p.order.id}`} className="text-link underline">{p.order.number}</Link></td><td>{p.failureReason}</td><td><ActionButton size="sm" path={`/admin/payments/${p.id}/resolve-mismatch`} success="Refund started" confirm={{ title: "Return this payment?", body: "We ask the provider what it received and refund exactly that amount.", action: "Refund the buyer" }}>Refund the buyer</ActionButton></td></tr>)}</Table></section>}
      {refunds.length > 0 && <section className="mb-9"><h2 className="mb-3 text-xl">Refunds in progress</h2><Table label="Open refunds" head={["Order", "Amount", "Status", "Reason", "Started"]}>{refunds.map((r) => <tr key={r.id}><td><Link href={`/admin/orders/${r.order.id}`} className="text-link underline">{r.order.number}</Link></td><td className="tabular">{formatMoney(r.amountMinor, r.payment.currency)}</td><td><Status value={r.status} /></td><td>{r.failureReason ?? r.reason}</td><td className="whitespace-nowrap">{formatDateTime(r.createdAt)}</td></tr>)}</Table></section>}
      <h2 className="mb-3 text-xl">All payments</h2>
      <FilterTabs base="/admin/payments" current={status} options={[{ value: "", label: "All" }, ...Object.values(PaymentStatus).map((s) => ({ value: s, label: statusLabel(s) }))]} />
      {payments.items.length ? <Table label="Payments" head={["Order", "Provider", "Amount", "Status", "Date"]}>{payments.items.map((p) => <tr key={p.id}><td><Link href={`/admin/orders/${p.order.id}`} className="text-link underline">{p.order.number}</Link><span className="block text-[0.95rem] text-muted">{p.order.itemTitle}</span></td><td>{PROVIDER_LABELS[p.provider]}<span className="block text-[0.95rem] text-muted">{p.providerPaymentId}</span></td><td className="tabular">{formatMoney(p.amountMinor, p.currency)}</td><td><Status value={p.status} /></td><td className="whitespace-nowrap">{formatDateTime(p.createdAt)}</td></tr>)}</Table> : <Empty title="No payments here">Online payments show up once buyers start checkout.</Empty>}
      <Pagination page={payments.page} pages={payments.pages} base="/admin/payments" params={{ status }} />
      {health.runs.length > 0 && <section className="mt-9"><h2 className="mb-3 text-xl">Recent reconciliations</h2><Table label="Reconciliation runs" head={["Started", "By", "Checked", "Corrected", "Mismatched", "Errors"]}>{health.runs.map((r) => <tr key={r.id} className="tabular"><td>{formatDateTime(r.startedAt)}</td><td>{humanize(r.trigger)}</td><td>{r.checked}</td><td>{r.corrected}</td><td>{r.mismatched}</td><td>{r.errors}</td></tr>)}</Table></section>}
    </>
  );
}
