"use client";
import Link from "next/link";
import { useState } from "react";
import { leave } from "@/components/layout/nav";
import { Button } from "@/components/ui/button";
import { api } from "@/lib/api-client";
import { toast } from "@/components/ui/toast";

export function ConsentForm({ policies, next }: { policies: { id: string; title: string; href: string; version: number; changeNote: string | null }[]; next: string }) {
  const [ticked, setTicked] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  async function accept() {
    setBusy(true);
    try {
      await api("POST", "/me/consents", { body: { kind: "POLICY", policyIds: policies.map((p) => p.id) } });
      location.assign(next);
    } catch (e) { toast((e as Error).message, "bad"); setBusy(false); }
  }
  return (
    <div className="grid gap-5">
      {policies.map((p) => (
        <label key={p.id} className="flex items-start gap-3 rounded-lg border border-line bg-surface p-4">
          <input type="checkbox" className="mt-0.5 size-5 accent-[var(--leaf)]" onChange={(e) => setTicked((t) => (e.target.checked ? [...t, p.id] : t.filter((x) => x !== p.id)))} />
          <span>I have read and accept the <Link href={p.href} target="_blank" className="font-semibold text-link underline">{p.title}</Link>{p.changeNote && <span className="block text-[0.95rem] text-muted">Version {p.version}: {p.changeNote}</span>}</span>
        </label>
      ))}
      <div className="flex flex-wrap gap-3"><Button size="lg" busy={busy} disabled={ticked.length !== policies.length} onClick={accept}>Accept and continue</Button><Button size="lg" variant="secondary" onClick={leave}>Sign out</Button></div>
      <p className="text-muted">If you do not accept, you can <Link href="/account/delete" className="underline">delete your account</Link>.</p>
    </div>
  );
}
