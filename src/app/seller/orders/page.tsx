import type { Metadata } from "next";
import { OrderList } from "@/components/orders/order-list";
import { Empty, PageHeader } from "@/components/ui/display";
import { OrderStatus } from "@/generated/prisma/enums";
import { first, oneOf, type SearchParams } from "@/lib/load";
import { pageSchema } from "@/lib/pagination";
import { requirePage } from "@/lib/session";
import { listOrders } from "@/modules/orders/service";
export const metadata: Metadata = { title: "Orders" };
export default async function Page({ searchParams }: { searchParams: SearchParams }) {
  const [actor, sp] = [await requirePage("/seller/orders", "seller:portal"), await first(searchParams)];
  const status = oneOf(sp.status, OrderStatus);
  return <><PageHeader title="Orders" /><OrderList as="seller" base="/seller/orders" status={status} orders={await listOrders(actor, "seller", { ...pageSchema.parse(sp), status })} empty={<Empty title="No orders yet">An order starts when you accept a request or a buyer pays online.</Empty>} /></>;
}
