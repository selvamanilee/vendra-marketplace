import Link from "next/link";
import { ListingGrid, Photo } from "@/components/listings/card";
import { SearchBox } from "@/components/layout/search-box";
import { LinkButton } from "@/components/ui/button";
import { CategoryIcon } from "@/components/ui/category-icon";
import { Empty, PriceTag } from "@/components/ui/display";
import { cities } from "@/config/locations";
import { pluralize } from "@/lib/format";
import { getActor } from "@/lib/session";
import { getCategoryCounts, getCategoryTree } from "@/modules/categories/service";
import { getNewestListings } from "@/modules/listings/service";
import { getSavedIds } from "@/modules/wishlist/service";

export default async function HomePage() {
  const [actor, categories, counts, newest] = await Promise.all([getActor(), getCategoryTree(), getCategoryCounts(), getNewestListings(15)]);
  const hung = newest.filter((l) => l.media.length).slice(0, 3);
  const saved = await getSavedIds(actor, newest.map((l) => l.id));
  const sellHref = actor?.roles.includes("SELLER") ? "/seller/listings/new" : "/register/seller";
  return (
    <>
      <section data-has-search className="overflow-x-clip bg-band text-white">
        <div className="wrap grid items-center gap-x-12 lg:grid-cols-[1.1fr_1fr]">
          <div className="py-12 lg:py-20">
            <h1 className="text-[clamp(2.4rem,6.2vw,4.4rem)] leading-[0.98] font-extrabold [font-stretch:122%]">Buy it from someone nearby</h1>
            <p className="mt-5 max-w-[44ch] text-xl text-white/85">Ask the seller, agree a price, then pay in person or online.</p>
            <div className="mt-8 max-w-2xl"><SearchBox large cities={cities.map((c) => c.name)} /></div>
          </div>
          {hung.length === 3 && (
            <div className="relative grid grid-cols-3 gap-4 self-start pb-12 sm:gap-6 lg:pb-16">
              {/* The string the listings hang from; it sags between the pegs. */}
              <svg aria-hidden viewBox="0 0 600 60" preserveAspectRatio="none" className="absolute -inset-x-10 -top-px h-14 w-[calc(100%+5rem)]"><path d="M0 4Q300 74 600 4" fill="none" stroke="var(--marigold)" strokeWidth="2" vectorEffect="non-scaling-stroke" /></svg>
              {hung.map((l, i) => (
                <Link key={l.id} href={`/l/${l.slug}`} className="hang relative block" style={{ marginTop: ["1.35rem", "2.1rem", "1.35rem"][i], "--delay": `${i * 0.14}s`, "--tilt": ["-2deg", "0.8deg", "2.2deg"][i] } as React.CSSProperties}>
                  <span aria-hidden className="mx-auto block h-7 w-px bg-marigold sm:h-10" />
                  <span className="relative block aspect-[3/4] overflow-hidden rounded-lg bg-white/10"><Photo src={l.media[0]!.url} alt={l.title} priority sizes="(max-width: 1024px) 30vw, 190px" /></span>
                  <PriceTag minor={l.priceMinor} currency={l.currency} className="absolute -bottom-3 left-2 text-[0.95rem] sm:text-xl" />
                </Link>
              ))}
            </div>
          )}
        </div>
      </section>

      <section aria-labelledby="categories" className="wrap py-10">
        <h2 id="categories" className="sr-only">Categories</h2>
        <ul className="grid grid-cols-2 gap-x-6 gap-y-1 sm:grid-cols-4">
          {categories.map((c) => (
            <li key={c.id}>
              <Link href={`/search?category=${c.slug}`} className="group flex min-h-16 items-center gap-3 rounded-lg px-2 hover:bg-sunken">
                <CategoryIcon name={c.icon} strokeWidth={1.6} className="size-7 shrink-0 text-link" />
                <span className="min-w-0"><span className="block leading-tight font-semibold">{c.name}</span><span className="text-[0.95rem] text-muted">{pluralize(counts[c.id] ?? 0, "listing")}</span></span>
              </Link>
            </li>
          ))}
        </ul>
      </section>

      <section aria-labelledby="new" className="wrap">
        <div className="mb-5 flex items-baseline justify-between gap-4"><h2 id="new" className="text-2xl">Just listed</h2><Link href="/search?sort=newest" className="font-semibold text-link hover:underline">See all listings</Link></div>
        {newest.length ? <ListingGrid items={newest.slice(hung.length === 3 && newest.length > 6 ? 3 : 0)} saved={saved} signedIn={Boolean(actor)} />
          : <Empty title="Nothing is listed yet" action={<LinkButton href={sellHref}>List the first item</LinkButton>}>New listings appear here as soon as they are approved.</Empty>}
      </section>

      <section aria-labelledby="pay" className="wrap mt-16 grid gap-x-12 gap-y-8 lg:grid-cols-[1fr_1.6fr]">
        <div><h2 id="pay" className="text-3xl">Two ways to pay</h2><p className="mt-3 text-muted">The seller chooses which ones to accept. You see them before you commit.</p></div>
        <div className="grid gap-8 sm:grid-cols-2">
          <div><h3 className="text-xl">In person</h3><p className="mt-2">Meet the seller, check the item, and pay by cash or UPI. That money goes straight between you, so we cannot reverse it. Look before you pay.</p></div>
          <div><h3 className="text-xl">Online</h3><p className="mt-2">Pay by UPI, card or net banking through a licensed payment provider. If the order is cancelled before handover, the refund starts at once.</p></div>
        </div>
      </section>

      <section className="wrap mt-16">
        <div className="flex flex-wrap items-center justify-between gap-6 rounded-xl bg-marigold px-6 py-9 text-on-marigold sm:px-10">
          <div><h2 className="text-3xl">Something you no longer use?</h2><p className="mt-2 max-w-[48ch] text-lg">Take a few photos and set a price. Someone will check the listing before it goes live.</p></div>
          <LinkButton href={sellHref} size="lg" className="bg-on-marigold! text-marigold! hover:opacity-90">List an item</LinkButton>
        </div>
      </section>
    </>
  );
}
