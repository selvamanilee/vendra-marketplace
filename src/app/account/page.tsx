import type { Metadata } from "next";
import Link from "next/link";
import { DeleteAccountForm, ExportButton, MarketingForm, PasswordForm, ProfileForm, SignOutEverywhere } from "@/components/account/settings";
import { ActionButton } from "@/components/ui/action";
import { LinkButton } from "@/components/ui/button";
import { Notice, PageHeader, Panel } from "@/components/ui/display";
import { formatDate } from "@/lib/format";
import { requirePage } from "@/lib/session";
import { can } from "@/modules/identity/domain";
import { hasPassword } from "@/modules/identity/service";
import { getConsentState } from "@/modules/policies/service";
export const metadata: Metadata = { title: "Account settings" };
export default async function Page() {
  const actor = await requirePage("/account");
  const [password, consent] = await Promise.all([hasPassword(actor.id), getConsentState(actor.id)]);
  return (
    <>
      <PageHeader title="Account settings" />
      <div className="grid max-w-3xl gap-6">
        {!actor.emailVerified && <Notice tone="warn" className="flex flex-wrap items-center justify-between gap-3"><span>Confirm your email address to buy, sell and message.</span><ActionButton path="/auth/resend-verification" success="Link sent. Check your inbox." variant="secondary" size="sm">Send the link again</ActionButton></Notice>}
        {!can(actor, "buyer:portal") && <Panel title="Buying"><p className="mb-4 text-muted">Buying is off for this account.</p><ActionButton path="/me/buying" success="Buying is on" redirectTo="/buyer">Turn on buying</ActionButton></Panel>}
        <Panel title="Profile"><ProfileForm user={actor} /></Panel>
        {!can(actor, "seller:portal") && <Panel title="Selling"><p className="mb-4 text-muted">Add a seller profile to list your own items.</p><LinkButton href="/register/seller" variant="secondary">Start selling</LinkButton></Panel>}
        <Panel title={password ? "Password" : "Add a password"}><PasswordForm hasPassword={password} /></Panel>
        <Panel title="Sessions"><p className="mb-4 text-muted">Lost a phone or used a shared computer? This ends every session, including this one.</p><SignOutEverywhere /></Panel>
        <Panel title="Marketing"><MarketingForm key={String(consent.marketing)} granted={consent.marketing} /></Panel>
        <Panel title="Your data">
          <p className="mb-4 text-muted">Get a copy of everything linked to your account, as a JSON file.</p><ExportButton />
          {consent.history.length > 0 && <details className="mt-5"><summary className="text-link">Consent history</summary><ul className="mt-2 text-muted">{consent.history.map((c) => <li key={c.id}>{formatDate(c.createdAt)}: {c.granted ? "accepted" : "declined"} {c.policy ? `${c.policy.title}, version ${c.policy.version}` : "marketing emails"}</li>)}</ul></details>}
        </Panel>
        <Panel title="Delete account"><DeleteCopy /><DeleteAccountForm hasPassword={password} /></Panel>
      </div>
    </>
  );
}
const DeleteCopy = () => <p className="mb-5 text-muted">Your profile, listings and saved items go away and you cannot undo this. We keep order and payment records for as long as the law requires, as the <Link href="/legal/privacy" className="underline">privacy policy</Link> explains.</p>;
