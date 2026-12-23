import type { Metadata } from "next";
import Link from "next/link";
import { PayoutReview } from "@/components/admin/forms";
import { Empty, FilterTabs, PageHeader, Status, Table } from "@/components/ui/display";
import { PROVIDER_LABELS } from "@/config/labels";
import { PayoutAccountStatus } from "@/generated/prisma/enums";
import { formatDate, humanize } from "@/lib/format";
import { first, oneOf, type SearchParams } from "@/lib/load";
import { requirePage } from "@/lib/session";
import { listPayoutAccounts } from "@/modules/sellers/service";
export const metadata: Metadata = { title: "Payout accounts" };
export default async function Page({ searchParams }: { searchParams: SearchParams }) {
  const [actor, sp] = [await requirePage("/admin/payouts", "admin:payments"), await first(searchParams)];
  const status = oneOf(sp.status, PayoutAccountStatus);
  const list = await listPayoutAccounts(actor, status);
  return (
    <>
      <PageHeader title="Payout accounts" intro="Create the seller’s account in the provider’s dashboard first. The provider does the identity checks. Then connect the account ID here." />
      <FilterTabs base="/admin/payouts" current={status} options={[{ value: "", label: "All" }, ...Object.values(PayoutAccountStatus).map((s) => ({ value: s, label: humanize(s) }))]} />
      {list.length ? <Table label="Payout accounts" head={["Seller", "Provider", "Status", "Requested", "Decision"]}>{list.map((a) => <tr key={a.id}><td><Link href={`/admin/users/${a.seller.userId}`} className="font-medium text-link hover:underline">{a.seller.displayName}</Link><span className="block text-[0.95rem] text-muted">{a.seller.legalName ?? a.contactEmail}</span></td><td>{PROVIDER_LABELS[a.provider]}<span className="block text-[0.95rem] text-muted">{a.providerAccountId}</span></td><td><Status value={a.status} /></td><td className="whitespace-nowrap">{formatDate(a.createdAt)}</td><td><PayoutReview id={a.id} status={a.status} accountId={a.providerAccountId} provider={PROVIDER_LABELS[a.provider]} /></td></tr>)}</Table> : <Empty title="No requests here">Sellers ask for online payments from their portal.</Empty>}
    </>
  );
}
