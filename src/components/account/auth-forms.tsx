"use client";
import Link from "next/link";
import { signIn } from "next-auth/react";
import { useState, type FormEvent } from "react";
import { Button, LinkButton } from "@/components/ui/button";
import { Notice } from "@/components/ui/display";
import { ApiForm, Check, Choices, Field, Select, Submit, TextArea } from "@/components/ui/form";

const PROBLEMS: Record<string, string> = {
  invalid: "The email or password is not right. Try again, or reset your password.",
  suspended: "This account is suspended. File a complaint if you think this is a mistake.",
  limited: "Too many attempts. Wait 15 minutes, or reset your password.",
};

export function LoginForm({ next, google, error }: { next: string; google: boolean; error?: string }) {
  const [problem, setProblem] = useState<string | null>(error ? (PROBLEMS[error] ?? "That sign-in did not work. Try again.") : null);
  const [busy, setBusy] = useState(false);
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const data = new FormData(e.currentTarget);
    setBusy(true); setProblem(null);
    try {
      const r = await signIn("credentials", { email: data.get("email"), password: data.get("password"), redirect: false });
      if (r?.ok && !r.error) return location.assign(next);
      setProblem(PROBLEMS[r?.code ?? ""] ?? "That sign-in did not work. Try again.");
    } catch {
      setProblem("You seem to be offline. Check your connection and try again.");
    }
    setBusy(false);
  }
  return (
    <div className="grid gap-6">
      {google && <><Button variant="secondary" size="lg" onClick={() => signIn("google", { redirectTo: next })}>Continue with Google</Button><p className="text-center text-muted">or use your email</p></>}
      <form onSubmit={submit} className="grid gap-5">
        <Field name="email" label="Email" type="email" autoComplete="email" required autoFocus />
        <Field name="password" label="Password" type="password" autoComplete="current-password" required />
        {problem && <p role="alert" className="rounded-lg bg-danger-soft px-4 py-3 text-danger">{problem}</p>}
        <Button type="submit" size="lg" busy={busy}>Sign in</Button>
        <Link href="/forgot-password" className="justify-self-start text-link hover:underline">Reset your password</Link>
      </form>
    </div>
  );
}

const Policies = () => <>I am 18 or older and I accept the <Link href="/legal/terms" target="_blank" className="text-link underline">terms of use</Link> and <Link href="/legal/privacy" target="_blank" className="text-link underline">privacy policy</Link></>;

export function RegisterForm({ next }: { next: string }) {
  const [email, setEmail] = useState<string | null>(null);
  if (email) return <Notice tone="good"><p className="text-xl font-semibold">Check your inbox</p><p className="mt-1">We sent a link to {email}. Open it to confirm your address, then sign in.</p><LinkButton href={`/login?next=${encodeURIComponent(next)}`} className="mt-4">Sign in</LinkButton></Notice>;
  return (
    <ApiForm<{ email: string }> action="/auth/register" onDone={(d) => setEmail(d.email)}>
      <Field name="name" label="Full name" autoComplete="name" />
      <Field name="email" label="Email" type="email" autoComplete="email" />
      <Field name="phone" label="Mobile number" optional type="tel" autoComplete="tel-national" prefix="" hint="Needed for online payment. Shared only with the other side of a confirmed order." />
      <Field name="password" label="Password" type="password" autoComplete="new-password" hint="At least 10 characters. A few random words work well." />
      <div className="grid gap-2"><Check name="acceptPolicies" label={<Policies />} /><Check name="marketing" label="Email me occasional offers and tips. I can stop this at any time." /></div>
      <Submit size="lg">Create account</Submit>
    </ApiForm>
  );
}

export type SellerValues = { displayName: string; about: string | null; type: "INDIVIDUAL" | "BUSINESS"; legalName: string | null; gstin: string | null; businessAddress: string | null; supportEmail: string | null; supportPhone: string | null; city: string };
export function SellerForm({ cities, initial, suggested }: { cities: string[]; initial?: SellerValues; suggested?: string }) {
  const [type, setType] = useState<string>(initial?.type ?? "INDIVIDUAL");
  const onboarding = !initial;
  return (
    <ApiForm action="/seller/profile" method={onboarding ? "POST" : "PUT"} success={onboarding ? "You can start selling" : "Profile saved"} redirectTo={onboarding ? "/seller" : undefined}>
      <Choices name="type" label="Who is selling?" defaultValue={type} onChange={setType} options={[{ value: "INDIVIDUAL", label: "Me", hint: "I sell my own things now and then" }, { value: "BUSINESS", label: "A business", hint: "I sell as part of my trade" }]} />
      <Field name="displayName" label="Seller name" defaultValue={initial?.displayName ?? suggested} maxLength={60} hint="Buyers see this on your listings." />
      <Select name="city" label="City" placeholder="Choose a city" defaultValue={initial?.city} options={cities.map((c) => ({ value: c, label: c }))} />
      {type === "BUSINESS" && <>
        <Notice>Indian e-commerce rules require these details to be shown to buyers.</Notice>
        <Field name="legalName" label="Registered business name" defaultValue={initial?.legalName ?? ""} />
        <TextArea name="businessAddress" label="Business address" rows={3} defaultValue={initial?.businessAddress ?? ""} />
        <div className="grid gap-5 sm:grid-cols-2"><Field name="supportEmail" label="Support email" type="email" defaultValue={initial?.supportEmail ?? ""} /><Field name="supportPhone" label="Support phone" type="tel" optional defaultValue={initial?.supportPhone ?? ""} /></div>
        <Field name="gstin" label="GSTIN" optional maxLength={15} defaultValue={initial?.gstin ?? ""} />
      </>}
      <TextArea name="about" label="About you" optional maxLength={600} defaultValue={initial?.about ?? ""} />
      {onboarding && <Check name="acceptAgreement" label={<>I accept the <Link href="/legal/seller-agreement" target="_blank" className="text-link underline">seller agreement</Link></>} />}
      <Submit size="lg">{onboarding ? "Start selling" : "Save profile"}</Submit>
    </ApiForm>
  );
}

export function ForgotForm() {
  const [sent, setSent] = useState(false);
  if (sent) return <Notice tone="good">If that address has an account, a link is on its way. It works for one hour.</Notice>;
  return <ApiForm action="/auth/forgot-password" onDone={() => setSent(true)}><Field name="email" label="Email" type="email" autoComplete="email" /><Submit size="lg">Send reset link</Submit></ApiForm>;
}
export function ResetForm({ token }: { token: string }) {
  const [done, setDone] = useState(false);
  if (done) return <Notice tone="good"><p>Your password is changed and other devices are signed out.</p><LinkButton href="/login" className="mt-4">Sign in</LinkButton></Notice>;
  return <ApiForm action="/auth/reset-password" extra={{ token }} onDone={() => setDone(true)}><Field name="password" label="New password" type="password" autoComplete="new-password" hint="At least 10 characters" /><Submit size="lg">Change password</Submit></ApiForm>;
}
export function VerifyForm({ token }: { token: string }) {
  const [done, setDone] = useState(false);
  if (done) return <Notice tone="good"><p>Your email address is confirmed.</p><LinkButton href="/login" className="mt-4">Continue</LinkButton></Notice>;
  // A button rather than an automatic call: mail scanners open links, and this link works once.
  return <ApiForm action="/auth/verify-email" extra={{ token }} onDone={() => setDone(true)}><Submit size="lg">Confirm email address</Submit></ApiForm>;
}
