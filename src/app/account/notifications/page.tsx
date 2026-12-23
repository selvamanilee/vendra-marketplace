import type { Metadata } from "next";
import Link from "next/link";
import { PushToggle } from "@/components/account/push-toggle";
import { NotificationSettingsForm } from "@/components/account/settings";
import { ActionButton } from "@/components/ui/action";
import { Empty, PageHeader, Pagination, Panel } from "@/components/ui/display";
import { pushPublicKey } from "@/integrations/push";
import { cn, timeAgo } from "@/lib/format";
import { first, type SearchParams } from "@/lib/load";
import { pageSchema } from "@/lib/pagination";
import { requirePage } from "@/lib/session";
import { getNotificationSettings, listNotifications } from "@/modules/notifications/service";
export const metadata: Metadata = { title: "Notifications" };
export default async function Page({ searchParams }: { searchParams: SearchParams }) {
  const actor = await requirePage("/account/notifications");
  const [list, settings] = await Promise.all([listNotifications(actor, pageSchema.parse(await first(searchParams))), getNotificationSettings(actor.id)]);
  return (
    <>
      <PageHeader title="Notifications">{list.items.some((n) => !n.readAt) && <ActionButton path="/notifications" method="PATCH" body={{}} variant="secondary">Mark all as read</ActionButton>}</PageHeader>
      {list.items.length ? (
        <ul className="overflow-hidden rounded-xl border border-line bg-surface">{list.items.map((n) => (
          <li key={n.id} className="border-t border-line first:border-0"><Link href={n.href} className={cn("block px-5 py-4 hover:bg-sunken", !n.readAt && "border-l-4 border-marigold")}><span className="flex flex-wrap justify-between gap-x-4"><span className="font-semibold">{!n.readAt && <span className="sr-only">Unread: </span>}{n.title}</span><time className="text-[0.95rem] text-muted" dateTime={n.createdAt.toISOString()}>{timeAgo(n.createdAt)}</time></span><span className="text-muted">{n.body}</span></Link></li>
        ))}</ul>
      ) : <Empty title="Nothing new">Offers, orders and messages show up here.</Empty>}
      <Pagination page={list.page} pages={list.pages} base="/account/notifications" />
      <div className="mt-10 grid max-w-3xl gap-6"><Panel title="On this device"><PushToggle publicKey={pushPublicKey()} /></Panel><Panel title="What we send you"><NotificationSettingsForm initial={settings} /></Panel></div>
    </>
  );
}
