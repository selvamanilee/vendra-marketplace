import Image from "next/image";
import Link from "next/link";
import { PriceTag, Badge } from "@/components/ui/display";
import { cn, humanize, timeAgo } from "@/lib/format";
import type { ListingCard as Card } from "@/modules/listings/service";
import { isPhotoSample } from "@/modules/listings/domain";
import { SaveButton } from "./save-button";

export const Photo = ({ src, alt, sizes, className, priority }: { src?: string | null; alt: string; sizes: string; className?: string; priority?: boolean }) =>
  src ? <Image src={src} alt={alt} fill sizes={sizes} preload={priority} className={cn("object-cover", className)} /> : <span className="grid h-full place-items-center px-2 text-center text-muted">No photo</span>;

export function ListingCard({ listing, saved, signedIn, priority }: { listing: Card; saved?: boolean; signedIn: boolean; priority?: boolean }) {
  const sample = isPhotoSample(listing);
  return (
    <article className="group relative">
      <div className="relative aspect-[4/5] overflow-hidden rounded-lg bg-sunken">
        <Photo src={listing.media[0]?.url} alt="" priority={priority} sizes="(max-width: 640px) 48vw, (max-width: 1100px) 30vw, 290px" className={cn("transition-transform duration-500 ease-out group-hover:scale-[1.03]", sample && "bg-white object-contain!")} />
        {listing.status !== "ACTIVE" && <span className="absolute top-2 left-2"><Badge>{humanize(listing.status)}</Badge></span>}
        {sample && listing.status === "ACTIVE" && <span className="absolute top-2 left-2"><Badge>Sample</Badge></span>}
        <PriceTag minor={listing.priceMinor} currency={listing.currency} className="absolute bottom-3 left-2.5 text-[1.05rem] sm:text-lg" />
      </div>
      <h3 className="mt-2.5 line-clamp-2 leading-snug"><Link href={`/l/${listing.slug}`} className="after:absolute after:inset-0 after:rounded-lg">{listing.title}</Link></h3>
      <p className="mt-0.5 truncate text-[0.95rem] text-muted">{listing.locality ? `${listing.locality}, ` : ""}{listing.city}{listing.publishedAt && <span className="max-sm:hidden">, {timeAgo(listing.publishedAt)}</span>}</p>
      <SaveButton listingId={listing.id} saved={saved ?? false} signedIn={signedIn} title={listing.title} className="absolute top-2 right-2 z-10" />
    </article>
  );
}

export const listingGrid = "grid grid-cols-2 gap-x-4 gap-y-7 sm:grid-cols-3 sm:gap-x-5 lg:grid-cols-4";
export function ListingGrid({ items, saved, signedIn }: { items: Card[]; saved: Set<string>; signedIn: boolean }) {
  return <ul className={listingGrid}>{items.map((l, i) => <li key={l.id}><ListingCard listing={l} saved={saved.has(l.id)} signedIn={signedIn} priority={i < 2} /></li>)}</ul>;
}
