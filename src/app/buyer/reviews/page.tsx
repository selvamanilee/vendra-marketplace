import type { Metadata } from "next";
import Link from "next/link";
import { LinkButton } from "@/components/ui/button";
import { Empty, PageHeader, Stars } from "@/components/ui/display";
import { formatDate } from "@/lib/format";
import { requirePage } from "@/lib/session";
import { getOrdersToReview, getWrittenReviews } from "@/modules/reviews/service";
export const metadata: Metadata = { title: "Reviews" };
export default async function Page() {
  const actor = await requirePage("/buyer/reviews", "buyer:portal");
  const [todo, written] = await Promise.all([getOrdersToReview(actor), getWrittenReviews(actor)]);
  return (
    <>
      <PageHeader title="Reviews" />
      {todo.length > 0 && <section className="mb-9"><h2 className="mb-3 text-xl">Waiting for your review</h2><ul className="grid gap-3">{todo.map((o) => <li key={o.id} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-line bg-surface p-4"><span className="font-medium">{o.itemTitle}</span><LinkButton size="sm" href={`/buyer/orders/${o.id}`}>Write review</LinkButton></li>)}</ul></section>}
      <h2 className="mb-3 text-xl">Reviews you wrote</h2>
      {written.length ? <ul className="grid gap-5">{written.map((r) => <li key={r.id} className="border-b border-line pb-4"><Stars rating={r.rating} /><p className="mt-1">{r.comment}</p><p className="text-[0.95rem] text-muted"><Link href={`/${r.ofSeller ? "buyer" : "seller"}/orders/${r.order.id}`} className="underline">{r.order.itemTitle}</Link>, {formatDate(r.createdAt)}</p></li>)}</ul> : <Empty title="No reviews yet">After an order is complete you can tell others how it went.</Empty>}
    </>
  );
}
