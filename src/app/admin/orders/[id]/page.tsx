import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { OrderView } from "@/components/orders/order-view";
import { load } from "@/lib/load";
import { requirePage } from "@/lib/session";
import { getOrder } from "@/modules/orders/service";
export const metadata: Metadata = { title: "Order" };
export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const order = await load(getOrder(await requirePage(`/admin/orders/${id}`, "admin:orders"), id));
  // An administrator's own purchase or sale is handled as a member, not as staff.
  if (order.party !== "admin") redirect(`/${order.party}/orders/${id}`);
  return <OrderView order={order} />;
}
