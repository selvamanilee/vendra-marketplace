import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { LinkButton } from "@/components/ui/button";
import { Notice } from "@/components/ui/display";
import { Prose } from "@/components/ui/markdown";
import { formatDate } from "@/lib/format";
import { POLICY_LABELS, policyFromSlug, policySlug } from "@/modules/policies/domain";
import { getPolicyHistory, getPublishedPolicies, getPublishedPolicy, renderPolicy } from "@/modules/policies/service";

type Props = { params: Promise<{ type: string }> };
export async function generateMetadata({ params }: Props): Promise<Metadata> { const t = policyFromSlug((await params).type); return { title: t ? POLICY_LABELS[t] : "Policy" }; }

export default async function PolicyPage({ params }: Props) {
  const type = policyFromSlug((await params).type);
  const policy = type && (await getPublishedPolicy(type));
  if (!policy) notFound();
  const [all, history, body] = await Promise.all([getPublishedPolicies(), getPolicyHistory(policy.type), renderPolicy(policy.body)]);
  return (
    <div className="wrap grid gap-10 py-9 lg:grid-cols-[14rem_minmax(0,1fr)]">
      <nav aria-label="Policies"><ul className="flex flex-wrap gap-x-5 lg:grid">{all.map((p) => <li key={p.id}><Link href={`/legal/${policySlug(p.type)}`} aria-current={p.type === policy.type ? "page" : undefined} className="inline-block py-1.5 text-muted hover:text-ink aria-[current]:font-semibold aria-[current]:text-ink">{POLICY_LABELS[p.type]}</Link></li>)}</ul></nav>
      <article>
        <h1 className="text-4xl">{policy.title}</h1>
        <p className="mt-2 text-muted">Version {policy.version}, in effect since {formatDate(policy.publishedAt!)}</p>
        {!policy.legalReviewedAt && <Notice tone="warn" className="mt-5 max-w-[68ch]">This version has not been reviewed by legal counsel yet and may change.</Notice>}
        <div className="mt-7"><Prose>{body}</Prose></div>
        {policy.type === "GRIEVANCE" && <div className="mt-7 flex flex-wrap gap-3"><LinkButton href="/help/complaint">File a complaint</LinkButton><LinkButton href="/help/track" variant="secondary">Track a complaint</LinkButton></div>}
        {history.length > 1 && <section className="mt-12"><h2 className="text-lg">Earlier versions</h2><ul className="mt-2 text-muted">{history.slice(1).map((v) => <li key={v.id}>Version {v.version}, {v.publishedAt && formatDate(v.publishedAt)}{v.changeNote && `: ${v.changeNote}`}</li>)}</ul></section>}
      </article>
    </div>
  );
}
