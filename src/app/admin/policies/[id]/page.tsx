import type { Metadata } from "next";
import { PolicyEditor } from "@/components/admin/forms";
import { ActionButton } from "@/components/ui/action";
import { PageHeader, Panel, Status } from "@/components/ui/display";
import { Prose } from "@/components/ui/markdown";
import { formatDate } from "@/lib/format";
import { load } from "@/lib/load";
import { requirePage } from "@/lib/session";
import { POLICY_LABELS } from "@/modules/policies/domain";
import { getPolicyById, renderPolicy } from "@/modules/policies/service";
export const metadata: Metadata = { title: "Policy" };
export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const p = await load(getPolicyById(await requirePage(`/admin/policies/${id}`, "admin:policies"), id));
  const path = `/admin/policies/${id}`;
  return (
    <>
      <PageHeader title={`${POLICY_LABELS[p.type]}, version ${p.version}`} intro={<span className="flex flex-wrap items-center gap-3"><Status value={p.status} />{p.legalReviewedAt ? `Reviewed by counsel ${formatDate(p.legalReviewedAt)}` : "Not reviewed by counsel"}</span>}>
        {!p.legalReviewedAt && <ActionButton variant="secondary" path={path} body={{ action: "mark-reviewed" }} success="Marked as reviewed" confirm={{ title: "Has a lawyer approved this text?", body: "This removes the notice on the public page and is recorded under your name.", action: "Yes, mark as reviewed" }}>Mark as reviewed</ActionButton>}
        {p.status === "DRAFT" && <><ActionButton path={path} body={{ action: "publish" }} success="Policy published" confirm={{ title: "Publish this version?", body: p.requiresConsent ? "Members must accept it before they continue. The current version is archived." : "The current version is archived.", action: "Publish" }}>Publish</ActionButton><ActionButton variant="danger" path={path} body={{ action: "delete-draft" }} success="Draft deleted" redirectTo="/admin/policies" confirm={{ title: "Delete this draft?", body: "You cannot undo this.", action: "Delete draft" }}>Delete draft</ActionButton></>}
      </PageHeader>
      <Panel>{p.status === "DRAFT" ? <PolicyEditor key={p.updatedAt.toISOString()} initial={p} /> : <Prose>{await renderPolicy(p.body)}</Prose>}</Panel>
    </>
  );
}
