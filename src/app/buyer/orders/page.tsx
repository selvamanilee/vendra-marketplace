import type { Metadata } from "next";
import { OrderList } from "@/components/orders/order-list";
import { LinkButton } from "@/components/ui/button";
import { Empty, PageHeader } from "@/components/ui/display";
import { OrderStatus } from "@/generated/prisma/enums";
import { first, oneOf, type SearchParams } from "@/lib/load";
import { pageSchema } from "@/lib/pagination";
import { requirePage } from "@/lib/session";
import { listOrders } from "@/modules/orders/service";
export const metadata: Metadata = { title: "Your orders" };
export default async function Page({ searchParams }: { searchParams: SearchParams }) {
  const [actor, sp] = [await requirePage("/buyer/orders", "buyer:portal"), await first(searchParams)];
  const status = oneOf(sp.status, OrderStatus);
  return <><PageHeader title="Your orders" /><OrderList as="buyer" base="/buyer/orders" status={status} orders={await listOrders(actor, "buyer", { ...pageSchema.parse(sp), status })} empty={<Empty title="You have not bought anything yet" action={<LinkButton href="/search">Browse listings</LinkButton>}>Orders appear here once a seller accepts your request or you pay online.</Empty>} /></>;
}
