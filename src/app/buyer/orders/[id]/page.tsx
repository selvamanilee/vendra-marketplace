import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { OrderView } from "@/components/orders/order-view";
import { first, load, type SearchParams } from "@/lib/load";
import { requirePage } from "@/lib/session";
import { getOrder } from "@/modules/orders/service";
export const metadata: Metadata = { title: "Order" };
export default async function Page({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: SearchParams }) {
  const [{ id }, sp] = [await params, await first(searchParams)];
  const actor = await requirePage(`/buyer/orders/${id}`, "buyer:portal");
  const order = await load(getOrder(actor, id));
  if (order.party !== "buyer") notFound();
  const returning = order.payments.find((p) => p.id === sp.payment)?.id;
  return <OrderView order={order} needsPhone={!actor.phone && !order.shippingAddress?.phone} payNow={sp.pay === "1"} returning={returning} />;
}
