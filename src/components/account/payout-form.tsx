"use client";
import { ApiForm, Field, Select, Submit } from "@/components/ui/form";
import { PROVIDER_LABELS } from "@/config/labels";
export function PayoutForm({ providers, email }: { providers: (keyof typeof PROVIDER_LABELS)[]; email: string }) {
  return <ApiForm action="/seller/payout-accounts" success="Request sent" className="max-w-xl"><Select name="provider" label="Payment provider" options={providers.map((p) => ({ value: p, label: PROVIDER_LABELS[p] }))} /><Field name="contactEmail" label="Email for the provider" type="email" defaultValue={email} hint="The provider writes here to verify your identity and bank account." /><Submit>Request online payments</Submit></ApiForm>;
}
