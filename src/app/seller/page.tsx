import type { Metadata } from "next";
import Link from "next/link";
import { LinkButton } from "@/components/ui/button";
import { StatTile, TimeChart } from "@/components/ui/charts";
import { Empty, FilterTabs, Notice, PageHeader, Panel, Table } from "@/components/ui/display";
import { formatNumber, pluralize } from "@/lib/format";
import { first, type SearchParams } from "@/lib/load";
import { requirePage } from "@/lib/session";
import { getSellerAnalytics } from "@/modules/analytics/service";
export const metadata: Metadata = { title: "Selling" };
export default async function Page({ searchParams }: { searchParams: SearchParams }) {
  const actor = await requirePage("/seller", "seller:portal");
  const { days: raw } = await first(searchParams);
  const days = raw === "7" || raw === "90" ? Number(raw) : 30;
  const a = await getSellerAnalytics(actor, days);
  const todo = [
    a.toDo.requests && { href: "/seller/requests?status=PENDING", text: `Answer ${pluralize(a.toDo.requests, "request")}` },
    a.toDo.dispatch && { href: "/seller/orders?status=CONFIRMED", text: `Hand over ${pluralize(a.toDo.dispatch, "order")}` },
    a.toDo.rejected && { href: "/seller/listings?status=REJECTED", text: `Fix ${pluralize(a.toDo.rejected, "listing")}` },
  ].filter((t) => t !== 0);
  return (
    <>
      <PageHeader title="Selling"><LinkButton variant="marigold" href="/seller/listings/new">Add a listing</LinkButton></PageHeader>
      {!actor.emailVerified && <Notice tone="warn" className="mb-6">Confirm your email address before you publish. <Link href="/account" className="font-semibold underline">Send the link again</Link></Notice>}
      {todo.length > 0 && <Panel title="Waiting for you" className="mb-6"><ul className="flex flex-wrap gap-3">{todo.map((t) => <li key={t.href}><LinkButton variant="secondary" href={t.href}>{t.text}</LinkButton></li>)}</ul></Panel>}
      <FilterTabs base="/seller" param="days" current={String(days)} options={[{ value: "7", label: "7 days" }, { value: "30", label: "30 days" }, { value: "90", label: "90 days" }]} />
      <div className="grid grid-cols-2 gap-4 xl:grid-cols-4"><StatTile label="Sales" value={a.revenueMinor} kind="money" change={a.revenueChange} /><StatTile label="Orders" value={a.orders} href="/seller/orders" /><StatTile label="Listing views" value={a.viewTotal} /><StatTile label="Active listings" value={a.activeListings} href="/seller/listings?status=ACTIVE" /></div>
      <div className="mt-6 grid gap-6 xl:grid-cols-2"><Panel><TimeChart key={`v${days}`} title="Views" data={a.views} /></Panel><Panel><TimeChart key={`s${days}`} title="Sales" data={a.sales} kind="money" /></Panel></div>
      <h2 className="mt-9 mb-3 text-xl">Most viewed listings</h2>
      {a.top.length ? <Table label="Most viewed listings" head={["Listing", "Views", "Saved", "Chats"]}>{a.top.map((l) => <tr key={l.id}><td><Link href={`/seller/listings/${l.id}/edit`} className="font-medium hover:underline">{l.title}</Link></td><td className="tabular">{formatNumber(l.viewCount)}</td><td className="tabular">{l._count.wishlistedBy}</td><td className="tabular">{l._count.conversations}</td></tr>)}</Table> : <Empty title="No views yet">Numbers appear once buyers open your listings.</Empty>}
    </>
  );
}
