import type { Metadata } from "next";
import { RequestList } from "@/components/orders/request-list";
import { Empty, PageHeader } from "@/components/ui/display";
import { PurchaseRequestStatus } from "@/generated/prisma/enums";
import { first, oneOf, type SearchParams } from "@/lib/load";
import { pageSchema } from "@/lib/pagination";
import { requirePage } from "@/lib/session";
import { listRequests } from "@/modules/requests/service";
export const metadata: Metadata = { title: "Requests" };
export default async function Page({ searchParams }: { searchParams: SearchParams }) {
  const [actor, sp] = [await requirePage("/seller/requests", "seller:portal"), await first(searchParams)];
  const status = oneOf(sp.status, PurchaseRequestStatus);
  return <><PageHeader title="Requests" intro="Buyers who want your items. Unanswered requests expire." /><RequestList as="seller" base="/seller/requests" status={status} requests={await listRequests(actor, "seller", { ...pageSchema.parse(sp), status })} empty={<Empty title="No requests yet">When a buyer makes an offer you can accept or decline it here.</Empty>} /></>;
}
