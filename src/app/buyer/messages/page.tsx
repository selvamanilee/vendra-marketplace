import type { Metadata } from "next";
import { Inbox } from "@/components/messages/inbox";
import { PageHeader } from "@/components/ui/display";
import { requirePage } from "@/lib/session";
import { listConversations } from "@/modules/messaging/service";
export const metadata: Metadata = { title: "Messages" };
export default async function Page() {
  const actor = await requirePage("/buyer/messages", "buyer:portal");
  return <><PageHeader title="Messages" /><Inbox base="/buyer/messages" items={await listConversations(actor, "buyer")} empty="Ask a seller something from any listing." /></>;
}
