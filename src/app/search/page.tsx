import type { Metadata } from "next";
import Link from "next/link";
import { ListingGrid } from "@/components/listings/card";
import { FilterForm, Filters, SortSelect } from "@/components/listings/filters";
import { LinkButton } from "@/components/ui/button";
import { Empty, Pagination } from "@/components/ui/display";
import { cities } from "@/config/locations";
import { pluralize } from "@/lib/format";
import { first, type SearchParams } from "@/lib/load";
import { getActor } from "@/lib/session";
import { getCategoryTree } from "@/modules/categories/service";
import { searchSchema } from "@/modules/listings/schemas";
import { searchListings } from "@/modules/listings/service";
import { getSavedIds } from "@/modules/wishlist/service";

type Props = { searchParams: SearchParams };
const present = async (sp: SearchParams) => Object.fromEntries(Object.entries(await first(sp)).filter((e): e is [string, string] => Boolean(e[1])));

export async function generateMetadata({ searchParams }: Props): Promise<Metadata> {
  const p = await present(searchParams);
  return { title: p.q ? `Results for ${p.q}` : "Browse listings", robots: Object.keys(p).some((k) => k !== "category") ? { index: false } : undefined };
}

export default async function SearchPage({ searchParams }: Props) {
  const params = await present(searchParams);
  const [actor, tree, results] = await Promise.all([getActor(), getCategoryTree(), searchListings(searchSchema.parse(params))]);
  const saved = await getSavedIds(actor, results.items.map((l) => l.id));
  const where = results.category?.node.name;
  const filterProps = { params, categories: tree, attributes: results.category?.node.attributes ?? [], cities: cities.map((c) => c.name), total: results.total };
  return (
    <div className="wrap grid gap-10 py-7 lg:grid-cols-[15rem_minmax(0,1fr)]">
      <aside aria-label="Filters" className="max-lg:hidden"><FilterForm {...filterProps} /></aside>
      <div>
        <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
          <div>
            {results.category?.parent && <Link href={`/search?category=${results.category.parent.slug}`} className="text-link hover:underline">{results.category.parent.name}</Link>}
            <h1 className="text-3xl">{params.q ? `“${params.q}”` : (where ?? "All listings")}</h1>
            <p className="mt-1 text-muted" aria-live="polite">{pluralize(results.total, "listing")}{params.q && where ? ` in ${where}` : ""}{params.city ? ` near ${params.city}` : ""}</p>
          </div>
          <div className="flex flex-wrap gap-3"><Filters {...filterProps} /><SortSelect key={params.sort} params={params} /></div>
        </div>
        {results.items.length ? <ListingGrid items={results.items} saved={saved} signedIn={Boolean(actor)} /> : (
          <Empty title="Nothing matches these filters" action={<LinkButton href={params.q ? `/search?q=${encodeURIComponent(params.q)}` : "/search"} variant="secondary">Clear filters</LinkButton>}>Try fewer words, a wider price range or a nearby city.</Empty>
        )}
        <Pagination page={results.page} pages={results.pages} base="/search" params={params} />
      </div>
    </div>
  );
}
