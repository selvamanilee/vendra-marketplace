import type { Metadata } from "next";
import { cache } from "react";
import { ListingGrid } from "@/components/listings/card";
import { ReportButton } from "@/components/listings/extras";
import { Avatar, Empty, Facts, Pagination, Stars } from "@/components/ui/display";
import { formatDate, pluralize } from "@/lib/format";
import { first, load, type SearchParams } from "@/lib/load";
import { getActor } from "@/lib/session";
import { searchSchema } from "@/modules/listings/schemas";
import { searchListings } from "@/modules/listings/service";
import { getSellerReviews } from "@/modules/reviews/service";
import { averageRating, getPublicSeller } from "@/modules/sellers/service";
import { getSavedIds } from "@/modules/wishlist/service";

type Props = { params: Promise<{ slug: string }>; searchParams: SearchParams };
const get = cache((slug: string) => load(getPublicSeller(slug)));
export async function generateMetadata({ params }: Props): Promise<Metadata> { return { title: (await get((await params).slug)).displayName }; }

export default async function SellerPage({ params, searchParams }: Props) {
  const [{ slug }, sp, actor] = await Promise.all([params, first(searchParams), getActor()]);
  const seller = await get(slug);
  const [listings, reviews] = await Promise.all([searchListings(searchSchema.parse({ seller: seller.userId, page: sp.page, sort: "newest" })), getSellerReviews(seller.userId, { page: 1, pageSize: 20 })]);
  const saved = await getSavedIds(actor, listings.items.map((l) => l.id));
  return (
    <div className="wrap py-8">
      <div className="flex flex-wrap items-start gap-5">
        <Avatar name={seller.displayName} className="size-16 text-2xl" />
        <div className="min-w-0 flex-1"><h1 className="text-3xl">{seller.displayName}</h1>
          <p className="mt-1 text-muted">{seller.type === "BUSINESS" ? "Business" : "Private seller"} in {seller.city}, {seller.state}. Joined {formatDate(seller.createdAt)}. {pluralize(seller.completed, "completed sale")}.</p>
          <div className="mt-2"><Stars rating={averageRating(seller)} count={seller.ratingCount} /></div>
          {seller.about && <p className="mt-4 max-w-[68ch] whitespace-pre-line">{seller.about}</p>}
          {seller.type === "BUSINESS" && <Facts className="mt-5 max-w-3xl" items={[["Legal name", seller.legalName], ["GSTIN", seller.gstin], ["Address", seller.businessAddress], ["Support", [seller.supportEmail, seller.supportPhone].filter(Boolean).join(", ")]]} />}
        </div>
        {actor && actor.id !== seller.userId && <ReportButton target="USER" targetId={seller.userId} what="seller" />}
      </div>
      <h2 className="mt-10 mb-5 text-2xl">{pluralize(listings.total, "listing")}</h2>
      {listings.items.length ? <ListingGrid items={listings.items} saved={saved} signedIn={Boolean(actor)} /> : <Empty title="Nothing for sale right now">Save this seller’s page and check again later.</Empty>}
      <Pagination page={listings.page} pages={listings.pages} base={`/s/${slug}`} />
      <h2 className="mt-12 mb-4 text-2xl">Reviews</h2>
      {reviews.items.length ? (
        <ul className="grid max-w-3xl gap-6">{reviews.items.map((r) => (
          <li key={r.id} className="border-b border-line pb-5"><div className="flex flex-wrap items-center justify-between gap-2"><Stars rating={r.rating} />{actor && <ReportButton target="REVIEW" targetId={r.id} what="review" />}</div>{r.comment && <p className="mt-1.5">{r.comment}</p>}<p className="mt-1 text-[0.95rem] text-muted">{r.author} bought “{r.item}”, {formatDate(r.createdAt)}</p></li>
        ))}</ul>
      ) : <p className="text-muted">No reviews yet. Buyers can leave one after an order is complete.</p>}
    </div>
  );
}
