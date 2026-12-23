import type { Metadata } from "next";
import { TrackComplaint } from "@/components/account/complaint-forms";
import { PageHeader } from "@/components/ui/display";
import { getActor } from "@/lib/session";
export const metadata: Metadata = { title: "Track a complaint" };
export default async function Page() {
  return <div className="wrap max-w-3xl py-10"><PageHeader title="Track a complaint" intro="Enter the ticket number from your email and the address you used." /><TrackComplaint email={(await getActor())?.email} /></div>;
}
