"use client";
import { useState } from "react";
import { leave } from "@/components/layout/nav";
import { ApiForm, Check, Field, Submit } from "@/components/ui/form";
import { Button } from "@/components/ui/button";
import { toast } from "@/components/ui/toast";
import { api } from "@/lib/api-client";

export function ProfileForm({ user }: { user: { name: string; email: string; phone: string | null } }) {
  return (
    <ApiForm action="/me" method="PATCH" success="Profile saved">
      <div className="grid gap-5 sm:grid-cols-2"><Field name="name" label="Full name" defaultValue={user.name} autoComplete="name" /><Field name="phone" label="Mobile number" optional type="tel" defaultValue={user.phone ?? ""} hint="Shared only with the other side of a confirmed order." /></div>
      <p className="text-muted">You sign in with {user.email}.</p>
      <Submit>Save profile</Submit>
    </ApiForm>
  );
}
export function PasswordForm({ hasPassword }: { hasPassword: boolean }) {
  return (
    <ApiForm action="/me/password" onDone={() => { toast("Password changed. Sign in again."); setTimeout(() => location.assign("/login"), 1200); }}>
      <div className="grid gap-5 sm:grid-cols-2">
        {hasPassword && <Field name="currentPassword" label="Current password" type="password" autoComplete="current-password" />}
        <Field name="newPassword" label="New password" type="password" autoComplete="new-password" hint="At least 10 characters" />
      </div>
      <Submit variant="secondary">Change password</Submit>
    </ApiForm>
  );
}
export function SignOutEverywhere() {
  const [busy, setBusy] = useState(false);
  return <Button variant="secondary" busy={busy} onClick={async () => { setBusy(true); try { await api("DELETE", "/me/sessions"); await leave(); } catch (e) { toast((e as Error).message, "bad"); setBusy(false); } }}>Sign out on every device</Button>;
}
export function ExportButton() {
  const [busy, setBusy] = useState(false);
  async function run() {
    setBusy(true);
    try {
      const res = await fetch("/api/v1/me/export");
      if (!res.ok) throw new Error((await res.json().catch(() => null))?.error?.message ?? "The download failed. Try again.");
      const url = URL.createObjectURL(await res.blob());
      Object.assign(document.createElement("a"), { href: url, download: "my-data.json" }).click();
      setTimeout(() => URL.revokeObjectURL(url), 10_000);
    } catch (e) { toast((e as Error).message, "bad"); }
    setBusy(false);
  }
  return <Button variant="secondary" busy={busy} onClick={run}>Download my data</Button>;
}
export function DeleteAccountForm({ hasPassword }: { hasPassword: boolean }) {
  return (
    <ApiForm action="/me" method="DELETE" onDone={leave}>
      {hasPassword && <Field name="password" label="Your password" type="password" autoComplete="current-password" />}
      <Field name="confirm" label="Type DELETE to confirm" autoComplete="off" />
      <Submit variant="danger">Delete my account</Submit>
    </ApiForm>
  );
}
export function MarketingForm({ granted }: { granted: boolean }) {
  return <ApiForm action="/me/consents" extra={(v) => ({ kind: "MARKETING_EMAIL", granted: v.granted })} success="Choice saved"><Check name="granted" label="Email me occasional offers and tips" defaultChecked={granted} /><Submit variant="secondary">Save choice</Submit></ApiForm>;
}
export function NotificationSettingsForm({ initial }: { initial: { emailOrders: boolean; emailMessages: boolean; pushOrders: boolean; pushMessages: boolean } }) {
  return (
    <ApiForm action="/me/notification-settings" method="PUT" success="Settings saved">
      <div className="grid gap-6 sm:grid-cols-2">
        <fieldset><legend className="mb-1 font-medium">Email</legend><Check name="emailOrders" label="Orders, offers and listings" defaultChecked={initial.emailOrders} /><Check name="emailMessages" label="New messages" defaultChecked={initial.emailMessages} /></fieldset>
        <fieldset><legend className="mb-1 font-medium">This device and others you turned on</legend><Check name="pushOrders" label="Orders, offers and listings" defaultChecked={initial.pushOrders} /><Check name="pushMessages" label="New messages" defaultChecked={initial.pushMessages} /></fieldset>
      </div>
      <Submit variant="secondary">Save settings</Submit>
    </ApiForm>
  );
}
