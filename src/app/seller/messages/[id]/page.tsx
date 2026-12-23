import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { ConversationView } from "@/components/messages/conversation";
import { load } from "@/lib/load";
import { requirePage } from "@/lib/session";
import { getConversation, readMessages } from "@/modules/messaging/service";
export const metadata: Metadata = { title: "Conversation" };
export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const actor = await requirePage(`/seller/messages/${id}`, "seller:portal");
  const conversation = await load(getConversation(actor, id));
  if (conversation.side !== "seller") redirect(`/${conversation.side}/messages/${id}`);
  return <ConversationView conversation={conversation} messages={await readMessages(actor, id)} />;
}
