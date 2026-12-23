import Link from "next/link";
import { Photo } from "@/components/listings/card";
import { ReportButton } from "@/components/listings/extras";
import { ActionButton } from "@/components/ui/action";
import { Status } from "@/components/ui/display";
import { formatMoney } from "@/lib/money";
import type { getConversation, readMessages } from "@/modules/messaging/service";
import { Thread } from "./thread";
type Props = { conversation: Awaited<ReturnType<typeof getConversation>>; messages: Awaited<ReturnType<typeof readMessages>> };
export function ConversationView({ conversation: c, messages }: Props) {
  return (
    <>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl">{c.side === "buyer" && c.sellerSlug ? <Link href={`/s/${c.sellerSlug}`} className="hover:underline">{c.otherName}</Link> : c.otherName}</h1>
        <div className="flex gap-1"><ReportButton target="USER" targetId={c.otherId} what="member" />{!c.blockedByMe && <ActionButton size="sm" variant="quiet" path={`/blocks/${c.otherId}`} method="PUT" success="Blocked" confirm={{ title: `Block ${c.otherName}?`, body: "Neither of you can message or buy from the other. Open orders stay open.", action: "Block" }}>Block</ActionButton>}</div>
      </div>
      <Link href={`/l/${c.listing.slug}`} className="mb-4 flex items-center gap-4 rounded-xl border border-line bg-surface p-3 hover:bg-sunken"><span className="relative size-14 shrink-0 overflow-hidden rounded-lg bg-sunken"><Photo src={c.listing.media[0]?.url} alt="" sizes="56px" /></span><span className="min-w-0 flex-1"><span className="block truncate font-medium">{c.listing.title}</span><span className="tabular text-muted">{formatMoney(c.listing.priceMinor)}</span></span><Status value={c.listing.status} /></Link>
      <Thread id={c.id} other={c.otherName} otherId={c.otherId} blocked={c.blockedByMe} initial={messages.map((m) => ({ ...m, createdAt: m.createdAt.toISOString() }))} />
    </>
  );
}
