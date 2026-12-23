import type { Metadata } from "next";
import { RequestList } from "@/components/orders/request-list";
import { LinkButton } from "@/components/ui/button";
import { Empty, PageHeader } from "@/components/ui/display";
import { PurchaseRequestStatus } from "@/generated/prisma/enums";
import { first, oneOf, type SearchParams } from "@/lib/load";
import { pageSchema } from "@/lib/pagination";
import { requirePage } from "@/lib/session";
import { listRequests } from "@/modules/requests/service";
export const metadata: Metadata = { title: "My requests" };
export default async function Page({ searchParams }: { searchParams: SearchParams }) {
  const [actor, sp] = [await requirePage("/buyer/requests", "buyer:portal"), await first(searchParams)];
  const status = oneOf(sp.status, PurchaseRequestStatus);
  return <><PageHeader title="My requests" intro="Offers you made to sellers." /><RequestList as="buyer" base="/buyer/requests" status={status} requests={await listRequests(actor, "buyer", { ...pageSchema.parse(sp), status })} empty={<Empty title="No requests yet" action={<LinkButton href="/search">Browse listings</LinkButton>}>Make an offer on a listing and the seller’s answer shows up here.</Empty>} /></>;
}
