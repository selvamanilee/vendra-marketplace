import type { Metadata } from "next";
import { ActionButton } from "@/components/ui/action";
import { Badge, Empty, FilterTabs, PageHeader, Pagination, Stars } from "@/components/ui/display";
import { formatDate } from "@/lib/format";
import { first, type SearchParams } from "@/lib/load";
import { pageSchema } from "@/lib/pagination";
import { requirePage } from "@/lib/session";
import { listReviewsForAdmin } from "@/modules/reviews/service";
export const metadata: Metadata = { title: "Reviews" };
export default async function Page({ searchParams }: { searchParams: SearchParams }) {
  const [actor, sp] = [await requirePage("/admin/reviews", "admin:moderate"), await first(searchParams)];
  const list = await listReviewsForAdmin(actor, { ...pageSchema.parse(sp), hidden: sp.show === "hidden" ? true : undefined });
  return (
    <>
      <PageHeader title="Reviews" intro="Hide a review only if it breaks the rules. A low rating alone is not a reason." />
      <FilterTabs base="/admin/reviews" param="show" current={sp.show === "hidden" ? "hidden" : ""} options={[{ value: "", label: "All" }, { value: "hidden", label: "Hidden" }]} />
      {list.items.length ? <ul className="grid gap-4">{list.items.map((r) => <li key={r.id} className="flex flex-wrap items-start justify-between gap-4 rounded-xl border border-line bg-surface p-5"><div className="min-w-0 flex-1"><div className="flex items-center gap-2"><Stars rating={r.rating} />{r.isHidden && <Badge tone="danger">Hidden</Badge>}</div><p className="mt-1">{r.comment ?? <span className="text-muted">No comment</span>}</p><p className="text-[0.95rem] text-muted">{r.author.name} about {r.subject.name}, “{r.order.itemTitle}”, {formatDate(r.createdAt)}</p></div><ActionButton size="sm" variant={r.isHidden ? "secondary" : "danger"} path={`/admin/reviews/${r.id}`} body={{ hidden: !r.isHidden }} success={r.isHidden ? "Review restored" : "Review hidden"}>{r.isHidden ? "Restore" : "Hide"}</ActionButton></li>)}</ul> : <Empty title="No reviews here" />}
      <Pagination page={list.page} pages={list.pages} base="/admin/reviews" params={{ show: sp.show }} />
    </>
  );
}
