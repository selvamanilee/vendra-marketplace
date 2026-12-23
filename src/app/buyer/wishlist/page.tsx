import type { Metadata } from "next";
import { ListingCard, listingGrid } from "@/components/listings/card";
import { LinkButton } from "@/components/ui/button";
import { Empty, PageHeader, Pagination } from "@/components/ui/display";
import { first, type SearchParams } from "@/lib/load";
import { formatMoney } from "@/lib/money";
import { pageSchema } from "@/lib/pagination";
import { requirePage } from "@/lib/session";
import { getWishlist } from "@/modules/wishlist/service";
export const metadata: Metadata = { title: "Saved items" };
export default async function Page({ searchParams }: { searchParams: SearchParams }) {
  const actor = await requirePage("/buyer/wishlist", "buyer:portal");
  const list = await getWishlist(actor, pageSchema.parse(await first(searchParams)));
  return (
    <>
      <PageHeader title="Saved items" />
      {list.items.length ? <ul className={listingGrid}>{list.items.map(({ listing, priceMinor }) => <li key={listing.id}><ListingCard listing={listing} saved signedIn />{listing.priceMinor < priceMinor && <p className="font-medium text-good">Down {formatMoney(priceMinor - listing.priceMinor)} since you saved it</p>}</li>)}</ul>
        : <Empty title="Nothing saved yet" action={<LinkButton href="/search">Browse listings</LinkButton>}>Tap the heart on a listing to keep it here and see when its price drops.</Empty>}
      <Pagination page={list.page} pages={list.pages} base="/buyer/wishlist" />
    </>
  );
}
