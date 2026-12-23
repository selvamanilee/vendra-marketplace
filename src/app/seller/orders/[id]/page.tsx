import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { OrderView } from "@/components/orders/order-view";
import { load } from "@/lib/load";
import { requirePage } from "@/lib/session";
import { getOrder } from "@/modules/orders/service";
export const metadata: Metadata = { title: "Order" };
export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const order = await load(getOrder(await requirePage(`/seller/orders/${id}`, "seller:portal"), id));
  if (order.party !== "seller") notFound();
  return <OrderView order={order} />;
}
