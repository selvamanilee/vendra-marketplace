import type { Metadata } from "next";
import { PayoutForm } from "@/components/account/payout-form";
import { Empty, Notice, PageHeader, Panel, Status } from "@/components/ui/display";
import { PROVIDER_LABELS } from "@/config/labels";
import { requirePage } from "@/lib/session";
import { enabledProviders } from "@/integrations/payments";
import { getOwnSellerProfile } from "@/modules/sellers/service";
import { getSetting } from "@/modules/settings/service";
export const metadata: Metadata = { title: "Online payments" };
export default async function Page() {
  const actor = await requirePage("/seller/payments", "seller:portal");
  const [profile, commerce] = [await getOwnSellerProfile(actor), await getSetting("commerce")];
  const accounts = profile.payoutAccounts;
  const open = enabledProviders().filter((p) => !accounts.some((a) => a.provider === p && (a.status === "ACTIVE" || a.status === "REQUESTED")));
  return (
    <>
      <PageHeader title="Online payments" intro="Buyers pay a licensed payment provider, which settles your share to your own bank account. We never hold your money or see your bank details." />
      {!commerce.onlinePaymentsEnabled && <Notice tone="warn" className="mb-6">Online payments are switched off on the site right now.</Notice>}
      {accounts.length > 0 && <Panel title="Your accounts" className="mb-6"><ul className="grid gap-4">{accounts.map((a) => <li key={a.id}><div className="flex items-center justify-between gap-3"><span className="font-semibold">{PROVIDER_LABELS[a.provider]}</span><Status value={a.status} /></div><p className="text-muted">{a.status === "REQUESTED" ? `We are setting this up. The provider will write to ${a.contactEmail}.` : a.status === "ACTIVE" ? "Ready. Turn on online payment in each listing you want to sell this way." : a.note}</p></li>)}</ul></Panel>}
      {open.length ? <Panel title="Set up an account"><p className="mb-5 max-w-[62ch] text-muted">Send a request. The provider verifies your identity and bank account, then we connect it here.{commerce.platformFeeBps > 0 && ` We charge ${commerce.platformFeeBps / 100}% of each online sale, taken when the payment is split.`}</p><PayoutForm providers={open} email={actor.email} /></Panel>
        : !accounts.length && <Empty title="Not available yet">No payment provider is connected to this site. Buyers can still pay you directly.</Empty>}
    </>
  );
}
