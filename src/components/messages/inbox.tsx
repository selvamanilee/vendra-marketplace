import Link from "next/link";
import { Photo } from "@/components/listings/card";
import { Empty } from "@/components/ui/display";
import { cn, timeAgo } from "@/lib/format";
import type { listConversations } from "@/modules/messaging/service";
export function Inbox({ items, base, empty }: { items: Awaited<ReturnType<typeof listConversations>>; base: string; empty: string }) {
  if (!items.length) return <Empty title="No messages yet">{empty}</Empty>;
  return (
    <ul className="overflow-hidden rounded-xl border border-line bg-surface">{items.map((c) => (
      <li key={c.id} className="border-t border-line first:border-0"><Link href={`${base}/${c.id}`} className="flex items-center gap-4 p-4 hover:bg-sunken">
        <span className="relative size-14 shrink-0 overflow-hidden rounded-lg bg-sunken"><Photo src={c.image} alt="" sizes="56px" /></span>
        <span className="min-w-0 flex-1"><span className="flex justify-between gap-3"><span className={cn("truncate", c.unread ? "font-bold" : "font-medium")}>{c.name}</span><span className="shrink-0 text-[0.95rem] text-muted">{timeAgo(c.at)}</span></span><span className="block truncate text-[0.95rem] text-muted">{c.title}</span><span className={cn("block truncate", c.unread && "font-semibold")}>{c.preview}</span></span>
        {c.unread && <span className="size-3 shrink-0 rounded-full bg-rani"><span className="sr-only">Unread</span></span>}
      </Link></li>
    ))}</ul>
  );
}
