import type { Metadata } from "next";
import { ComplaintForm } from "@/components/account/complaint-forms";
import { PageHeader } from "@/components/ui/display";
import { first, type SearchParams } from "@/lib/load";
import { getActor } from "@/lib/session";
import { getSetting } from "@/modules/settings/service";
export const metadata: Metadata = { title: "File a complaint" };
export default async function Page({ searchParams }: { searchParams: SearchParams }) {
  const [actor, g, { order }] = await Promise.all([getActor(), getSetting("grievance"), first(searchParams)]);
  return <div className="wrap max-w-3xl py-10"><PageHeader title="File a complaint" intro={`You get a ticket number at once, a reply within ${g.acknowledgeHours} hours, and we aim to resolve it within ${g.resolveDays} days. You do not need an account.`} /><ComplaintForm user={actor && { name: actor.name, email: actor.email }} orderNumber={order} /></div>;
}
