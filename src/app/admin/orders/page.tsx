import type { Metadata } from "next";
import { SearchForm } from "@/components/admin/search-form";
import { OrderList } from "@/components/orders/order-list";
import { Empty, PageHeader } from "@/components/ui/display";
import { OrderStatus } from "@/generated/prisma/enums";
import { first, oneOf, type SearchParams } from "@/lib/load";
import { pageSchema } from "@/lib/pagination";
import { requirePage } from "@/lib/session";
import { listOrders } from "@/modules/orders/service";
export const metadata: Metadata = { title: "Orders" };
export default async function Page({ searchParams }: { searchParams: SearchParams }) {
  const [actor, sp] = [await requirePage("/admin/orders", "admin:orders"), await first(searchParams)];
  const status = oneOf(sp.status, OrderStatus);
  return <><PageHeader title="Orders"><SearchForm base="/admin/orders" value={sp.q} label="Order number or item" hidden={{ status }} /></PageHeader><OrderList as="admin" base="/admin/orders" status={status} params={{ q: sp.q }} orders={await listOrders(actor, "admin", { ...pageSchema.parse(sp), status, q: sp.q })} empty={<Empty title="No orders found" />} /></>;
}
