import type { Metadata } from "next";
import Link from "next/link";
import { PolicyEditor } from "@/components/admin/forms";
import { Badge, Notice, PageHeader, Panel, Status, Table } from "@/components/ui/display";
import { formatDate, formatNumber } from "@/lib/format";
import { requirePage } from "@/lib/session";
import { POLICY_LABELS } from "@/modules/policies/domain";
import { listAllPolicies } from "@/modules/policies/service";
export const metadata: Metadata = { title: "Policies" };
export default async function Page() {
  const rows = await listAllPolicies(await requirePage("/admin/policies", "admin:policies"));
  const pending = rows.filter((p) => p.status === "PUBLISHED" && !p.legalReviewedAt).length;
  return (
    <>
      <PageHeader title="Policies" intro="Published text never changes. To edit a policy, save a new draft and publish it." />
      {pending > 0 && <Notice tone="warn" className="mb-6">{pending} published {pending === 1 ? "policy has" : "policies have"} not been reviewed by legal counsel. Have an Indian lawyer check them before launch.</Notice>}
      <Table label="Policies" head={["Policy", "Version", "Status", "Legal review", "Accepted by"]}>{rows.map((p) => <tr key={p.id}><td><Link href={`/admin/policies/${p.id}`} className="font-medium text-link hover:underline">{POLICY_LABELS[p.type]}</Link></td><td className="tabular">{p.version}</td><td><Status value={p.status} /></td><td>{p.legalReviewedAt ? formatDate(p.legalReviewedAt) : <Badge tone="warn">Not reviewed</Badge>}</td><td className="tabular">{p.requiresConsent ? formatNumber(p._count.consents) : "Not required"}</td></tr>)}</Table>
      <Panel title="Write a new version" className="mt-9"><PolicyEditor types={Object.entries(POLICY_LABELS).map(([value, label]) => ({ value, label }))} /></Panel>
    </>
  );
}
