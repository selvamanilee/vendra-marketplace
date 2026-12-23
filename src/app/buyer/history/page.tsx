import type { Metadata } from "next";
import { ListingGrid } from "@/components/listings/card";
import { ActionButton } from "@/components/ui/action";
import { Empty, PageHeader } from "@/components/ui/display";
import { requirePage } from "@/lib/session";
import { getRecentlyViewed, getSavedIds } from "@/modules/wishlist/service";
export const metadata: Metadata = { title: "Recently viewed" };
export default async function Page() {
  const actor = await requirePage("/buyer/history", "buyer:portal");
  const items = await getRecentlyViewed(actor);
  return <><PageHeader title="Recently viewed">{items.length > 0 && <ActionButton variant="secondary" path="/me/recently-viewed" method="DELETE" success="History cleared">Clear history</ActionButton>}</PageHeader>{items.length ? <ListingGrid items={items} saved={await getSavedIds(actor, items.map((i) => i.id))} signedIn /> : <Empty title="Nothing here yet">Listings you open show up here. Only you can see them.</Empty>}</>;
}
