import type { Metadata } from "next";
import Link from "next/link";
import { cache } from "react";
import { headers } from "next/headers";
import { ListingGrid } from "@/components/listings/card";
import { RecordView, ReportButton, ShareButton } from "@/components/listings/extras";
import { Gallery } from "@/components/listings/gallery";
import { PurchasePanel } from "@/components/listings/purchase";
import { SaveButton } from "@/components/listings/save-button";
import { LinkButton } from "@/components/ui/button";
import { Avatar, Facts, Notice, PriceTag, Stars } from "@/components/ui/display";
import { appUrl } from "@/config/env";
import { CONDITION_LABELS } from "@/config/labels";
import { formatDate, timeAgo } from "@/lib/format";
import { load } from "@/lib/load";
import { getActor } from "@/lib/session";
import { listAddresses } from "@/modules/addresses/service";
import { can } from "@/modules/identity/domain";
import { isPhotoSample } from "@/modules/listings/domain";
import { getListingPage } from "@/modules/listings/service";
import { parseMarks } from "@/modules/media/domain";
import { averageRating } from "@/modules/sellers/service";
import { getSavedIds } from "@/modules/wishlist/service";

type Props = { params: Promise<{ slug: string }> };
const get = cache(async (slug: string) => load(getListingPage(slug, await getActor())));

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { listing } = await get((await params).slug);
  const image = listing.media.find((m) => m.kind === "IMAGE")?.url;
  return { title: `${listing.title} in ${listing.city}`, description: listing.description.slice(0, 160), alternates: { canonical: `/l/${listing.slug}` }, robots: listing.status === "ACTIVE" ? undefined : { index: false }, openGraph: { images: image ? [image] : [] } };
}

export default async function ListingPage({ params }: Props) {
  const [{ slug }, actor, h] = await Promise.all([params, getActor(), headers()]);
  const { listing, facts, isSaved, related, onlineAvailable, isOwner } = await get(slug);
  const profile = listing.seller.sellerProfile;
  const addresses = actor && !isOwner ? await listAddresses(actor) : [];
  const saved = await getSavedIds(actor, related.map((r) => r.id));
  const viewer = !actor ? "guest" : !can(actor, "buyer:purchase") ? "no-buyer" : !actor.emailVerified ? "unverified" : "member";
  const jsonLd = {
    "@context": "https://schema.org", "@type": "Product", name: listing.title, description: listing.description, image: listing.media.filter((m) => m.kind === "IMAGE" && m.view !== "SPIN").map((m) => new URL(m.url, appUrl()).toString()),
    offers: { "@type": "Offer", price: listing.priceMinor / 100, priceCurrency: listing.currency, availability: `https://schema.org/${listing.status === "ACTIVE" ? "InStock" : "SoldOut"}`, itemCondition: `https://schema.org/${listing.condition === "NEW" ? "NewCondition" : "UsedCondition"}`, url: appUrl(`/l/${listing.slug}`) },
  };
  return (
    <div className="wrap py-6">
      <script type="application/ld+json" nonce={h.get("x-nonce") ?? undefined} suppressHydrationWarning dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replace(/</g, "\\u003c") }} />
      {listing.status === "ACTIVE" && !isOwner && <RecordView listingId={listing.id} />}
      <nav aria-label="Breadcrumb" className="mb-4 flex flex-wrap gap-x-2 text-muted">
        {listing.category.parent && <><Link className="hover:text-ink hover:underline" href={`/search?category=${listing.category.parent.slug}`}>{listing.category.parent.name}</Link><span aria-hidden>/</span></>}
        <Link className="hover:text-ink hover:underline" href={`/search?category=${listing.category.slug}`}>{listing.category.name}</Link>
      </nav>
      <div className="grid gap-x-10 gap-y-8 lg:grid-cols-[minmax(0,1fr)_23rem]">
        <div className="min-w-0"><Gallery items={listing.media.map(({ id, kind, url, width, height, view, marks, credit }) => ({ id, kind, url, width, height, view, marks: parseMarks(marks), credit }))} title={listing.title} /></div>
        <div className="lg:row-span-2">
          <div className="grid gap-5 lg:sticky lg:top-24">
            <div><h1 className="text-[1.7rem]">{listing.title}</h1><p className="mt-2 text-muted">{listing.locality ? `${listing.locality}, ` : ""}{listing.city}, {listing.state}{listing.publishedAt && `. Listed ${timeAgo(listing.publishedAt)}.`}</p></div>
            {isPhotoSample(listing) && <Notice tone="warn"><strong className="font-semibold">Sample listing.</strong> This item is not for sale.</Notice>}
            <div className="flex flex-wrap items-center gap-3"><PriceTag minor={listing.priceMinor} currency={listing.currency} className="text-3xl" /><span className="text-muted">{listing.negotiable ? "Open to offers" : "Fixed price"}</span></div>
            {isOwner ? <Notice><p className="mb-3">This is your listing{listing.status !== "ACTIVE" ? ", and buyers cannot order it right now" : ""}.</p><LinkButton href={`/seller/listings/${listing.id}/edit`} variant="secondary" size="sm">Edit listing</LinkButton></Notice>
              : listing.status === "ACTIVE" ? <PurchasePanel listing={{ id: listing.id, title: listing.title, priceMinor: listing.priceMinor, currency: listing.currency, quantity: listing.quantity, negotiable: listing.negotiable, allowDirect: listing.allowDirect }} online={onlineAvailable} addresses={addresses.map((a) => ({ id: a.id, label: a.label, line: `${a.line1}, ${a.city}` }))} viewer={viewer} />
              : <Notice tone="warn">{listing.status === "RESERVED" ? "Someone is buying this right now. Save it, and check back in case it becomes available." : "This item is no longer available."}</Notice>}
            <div className="flex flex-wrap items-center gap-2">
              {!isOwner && <SaveButton listingId={listing.id} saved={isSaved} signedIn={Boolean(actor)} title={listing.title} withLabel />}<ShareButton title={listing.title} />{actor && !isOwner && <ReportButton target="LISTING" targetId={listing.id} what="listing" />}
            </div>
            {profile && (
              <section aria-label="Seller" className="border-t border-line pt-5">
                <Link href={`/s/${profile.slug}`} className="flex items-center gap-3 rounded-lg hover:underline"><Avatar name={profile.displayName} /><span><span className="block font-semibold">{profile.displayName}</span><span className="text-[0.95rem] text-muted">{profile.type === "BUSINESS" ? "Business seller" : "Private seller"} since {formatDate(profile.createdAt)}</span></span></Link>
                <div className="mt-3"><Stars rating={averageRating(profile)} count={profile.ratingCount} /></div>
                {profile.type === "BUSINESS" && <Facts className="mt-4 sm:grid-cols-1" items={[["Legal name", profile.legalName], ["Address", profile.businessAddress], ["GSTIN", profile.gstin], ["Support", [profile.supportEmail, profile.supportPhone].filter(Boolean).join(", ")]]} />}
              </section>
            )}
          </div>
        </div>
        <div className="min-w-0">
          <h2 className="mb-4 text-xl">Details</h2>
          <Facts items={[["Condition", CONDITION_LABELS[listing.condition]], ...facts.map((f) => [f.label, f.value] as [string, string]), ["Available", listing.quantity > 1 ? listing.quantity : null], ["Payment", [listing.allowDirect && "In person", onlineAvailable && "Online"].filter(Boolean).join(" or ")]]} />
          <h2 className="mt-8 mb-3 text-xl">Description</h2>
          <p className="max-w-[68ch] break-words whitespace-pre-line">{listing.description}</p>
          <Notice className="mt-8 max-w-[68ch]"><strong className="font-semibold">Stay safe.</strong> Meet in a public place, check the item before paying, and never pay an advance to “hold” it. No one from our team will ask for your OTP or password.</Notice>
        </div>
      </div>
      {related.length > 0 && <section aria-labelledby="related" className="mt-14"><h2 id="related" className="mb-5 text-2xl">More in {listing.category.name}</h2><ListingGrid items={related} saved={saved} signedIn={Boolean(actor)} /></section>}
    </div>
  );
}
