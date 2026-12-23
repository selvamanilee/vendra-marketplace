import type { Metadata } from "next";
import { ReportButton } from "@/components/listings/extras";
import { Empty, PageHeader, Pagination, Stars } from "@/components/ui/display";
import { formatDate } from "@/lib/format";
import { first, type SearchParams } from "@/lib/load";
import { pageSchema } from "@/lib/pagination";
import { requirePage } from "@/lib/session";
import { getSellerReviews } from "@/modules/reviews/service";
import { averageRating, getOwnSellerProfile } from "@/modules/sellers/service";
export const metadata: Metadata = { title: "Reviews" };
export default async function Page({ searchParams }: { searchParams: SearchParams }) {
  const actor = await requirePage("/seller/reviews", "seller:portal");
  const [reviews, profile] = await Promise.all([getSellerReviews(actor.id, pageSchema.parse(await first(searchParams))), getOwnSellerProfile(actor)]);
  return <><PageHeader title="Reviews" intro={<Stars rating={averageRating(profile)} count={profile.ratingCount} />} />{reviews.items.length ? <ul className="grid gap-5">{reviews.items.map((r) => <li key={r.id} className="border-b border-line pb-4"><div className="flex justify-between"><Stars rating={r.rating} /><ReportButton target="REVIEW" targetId={r.id} what="review" /></div>{r.comment && <p className="mt-1">{r.comment}</p>}<p className="text-[0.95rem] text-muted">{r.author} bought “{r.item}”, {formatDate(r.createdAt)}</p></li>)}</ul> : <Empty title="No reviews yet">Buyers can review you once an order is complete.</Empty>}<Pagination page={reviews.page} pages={reviews.pages} base="/seller/reviews" /></>;
}
