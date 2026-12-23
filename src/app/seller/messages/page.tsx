import type { Metadata } from "next";
import { Inbox } from "@/components/messages/inbox";
import { PageHeader } from "@/components/ui/display";
import { requirePage } from "@/lib/session";
import { listConversations } from "@/modules/messaging/service";
export const metadata: Metadata = { title: "Messages" };
export default async function Page() {
  const actor = await requirePage("/seller/messages", "seller:portal");
  return <><PageHeader title="Messages" /><Inbox base="/seller/messages" items={await listConversations(actor, "seller")} empty="Buyers write to you from your listings." /></>;
}
