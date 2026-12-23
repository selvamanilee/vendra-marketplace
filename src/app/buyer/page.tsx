import type { Metadata } from "next";
import Link from "next/link";
import { ListingGrid } from "@/components/listings/card";
import { OrderRows } from "@/components/orders/order-list";
import { LinkButton } from "@/components/ui/button";
import { StatTile } from "@/components/ui/charts";
import { Empty, PageHeader } from "@/components/ui/display";
import { requirePage } from "@/lib/session";
import { getBuyerSummary } from "@/modules/analytics/service";
import { getOrdersToReview } from "@/modules/reviews/service";
import { getRecentlyViewed, getSavedIds } from "@/modules/wishlist/service";
export const metadata: Metadata = { title: "Buying" };
export default async function Page() {
  const actor = await requirePage("/buyer", "buyer:portal");
  const [s, recent, review] = await Promise.all([getBuyerSummary(actor), getRecentlyViewed(actor, 4), getOrdersToReview(actor)]);
  const saved = await getSavedIds(actor, recent.map((r) => r.id));
  return (
    <>
      <PageHeader title={`Hello, ${actor.name.split(" ")[0]}`}><LinkButton href="/search">Browse listings</LinkButton></PageHeader>
      <div className="grid grid-cols-2 gap-4 xl:grid-cols-4"><StatTile label="Purchases" value={s.purchases} href="/buyer/orders" /><StatTile label="Spent" value={s.spentMinor} kind="money" /><StatTile label="Open requests" value={s.requests} href="/buyer/requests?status=PENDING" /><StatTile label="Saved items" value={s.saved} href="/buyer/wishlist" /></div>
      {s.toPay.length > 0 && <section className="mt-9"><h2 className="mb-3 text-xl">Waiting for your payment</h2><OrderRows base="/buyer/orders" orders={s.toPay} /></section>}
      <section className="mt-9"><h2 className="mb-3 text-xl">On the way</h2>{s.incoming.length ? <OrderRows base="/buyer/orders" orders={s.incoming} /> : <Empty title="No open orders">Items you buy show here until you have them.</Empty>}</section>
      {review.length > 0 && <section className="mt-9"><h2 className="mb-3 text-xl">Leave a review</h2><ul className="grid gap-2">{review.slice(0, 3).map((o) => <li key={o.id}><Link className="text-link underline" href={`/buyer/orders/${o.id}`}>{o.itemTitle}</Link></li>)}</ul></section>}
      {recent.length > 0 && <section className="mt-9"><div className="mb-4 flex items-baseline justify-between"><h2 className="text-xl">Recently viewed</h2><Link href="/buyer/history" className="text-link hover:underline">See all</Link></div><ListingGrid items={recent} saved={saved} signedIn /></section>}
    </>
  );
}
