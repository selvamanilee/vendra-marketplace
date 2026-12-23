"use client";
import Link from "next/link";
import { useState } from "react";
import { Notice, Status } from "@/components/ui/display";
import { ApiForm, Field, Select, Submit, TextArea } from "@/components/ui/form";
import { COMPLAINT_LABELS, toOptions } from "@/config/labels";
import { formatDate, formatDateTime } from "@/lib/format";

export function ComplaintForm({ user, orderNumber }: { user: { name: string; email: string } | null; orderNumber?: string }) {
  const [done, setDone] = useState<{ ticket: string; resolveBy: string } | null>(null);
  if (done) return <Notice tone="good"><p className="text-xl font-semibold">Your ticket number is {done.ticket}</p><p className="mt-1">We aim to resolve this by {formatDate(done.resolveBy)}. We sent the number to your email. <Link href="/help/track" className="font-semibold underline">Track your complaint</Link></p></Notice>;
  return (
    <ApiForm<{ ticket: string; resolveBy: string }> action="/complaints" onDone={setDone}>
      <div className="grid gap-5 sm:grid-cols-2"><Field name="name" label="Your name" autoComplete="name" defaultValue={user?.name} /><Field name="email" label="Email" type="email" autoComplete="email" defaultValue={user?.email} readOnly={Boolean(user)} /></div>
      <div className="grid gap-5 sm:grid-cols-2"><Select name="category" label="What is it about?" placeholder="Choose one" options={toOptions(COMPLAINT_LABELS)} /><Field name="orderNumber" label="Order number" optional defaultValue={orderNumber} placeholder="VN-XXXXXXXX" /></div>
      <Field name="subject" label="Summary" maxLength={140} />
      <TextArea name="description" label="What happened?" rows={7} maxLength={5000} hint="Include dates, names and links if you have them." />
      <Submit size="lg">File complaint</Submit>
    </ApiForm>
  );
}

type Tracked = { ticket: string; subject: string; description: string; status: string; createdAt: string; resolveBy: string; resolution: string | null; updates: { id: string; body: string; createdAt: string; fromTeam: boolean }[] };
export function TrackComplaint({ email }: { email?: string }) {
  const [found, setFound] = useState<(Tracked & { email: string }) | null>(null);
  const [address, setAddress] = useState(email ?? "");
  return (
    <div className="grid gap-9">
      <ApiForm<Tracked> action="/complaints/track" onDone={(c) => setFound({ ...c, email: address })} className="sm:grid-cols-[1fr_1fr_auto] sm:items-start">
        <Field name="ticket" label="Ticket number" placeholder="GR-XXXXXXXX" autoCapitalize="characters" /><Field name="email" label="Email" type="email" value={address} onChange={(e) => setAddress(e.target.value)} /><Submit className="sm:mt-[1.95rem]">Find complaint</Submit>
      </ApiForm>
      {found && (
        <section aria-live="polite"><div className="flex flex-wrap items-center gap-3"><h2 className="text-2xl">{found.subject}</h2><Status value={found.status} /></div>
          <p className="mt-1 text-muted">Filed {formatDate(found.createdAt)}. Target date {formatDate(found.resolveBy)}.</p><p className="mt-4 whitespace-pre-line">{found.description}</p>
          <ol className="mt-6 grid gap-4">{found.updates.map((u) => <li key={u.id} className="border-l-3 border-marigold pl-4"><p className="font-semibold">{u.fromTeam ? "Our team" : "You"} <span className="font-normal text-muted">{formatDateTime(u.createdAt)}</span></p><p className="whitespace-pre-line">{u.body}</p></li>)}</ol>
          {["OPEN", "IN_REVIEW"].includes(found.status) && <ApiForm<Tracked> action="/complaints/reply" extra={{ ticket: found.ticket, email: found.email }} reset success="Reply sent" onDone={(c) => setFound({ ...c, email: found.email })} className="mt-7"><TextArea name="body" label="Add a reply" /><Submit variant="secondary">Send reply</Submit></ApiForm>}
        </section>
      )}
    </div>
  );
}
