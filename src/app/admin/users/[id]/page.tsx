import type { Metadata } from "next";
import Link from "next/link";
import { UserActions } from "@/components/admin/forms";
import { Facts, Notice, PageHeader, Panel, Status } from "@/components/ui/display";
import { ROLE_LABELS } from "@/config/labels";
import { formatDate, formatDateTime } from "@/lib/format";
import { load } from "@/lib/load";
import { requirePage } from "@/lib/session";
import { getUserForAdmin } from "@/modules/identity/service";
export const metadata: Metadata = { title: "Member" };
export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const actor = await requirePage(`/admin/users/${id}`, "admin:users");
  const u = await load(getUserForAdmin(actor, id));
  const s = u.sellerProfile;
  return (
    <>
      <PageHeader title={u.name} intro={<Status value={u.status} />} />
      {u.suspendedReason && <Notice tone="danger" className="mb-6">Suspended: {u.suspendedReason}</Notice>}
      {actor.id !== u.id && <div className="mb-6"><UserActions id={u.id} name={u.name} status={u.status} roles={u.roles} /></div>}
      <div className="grid gap-6">
        <Panel title="Account"><Facts items={[["Email", u.email], ["Email confirmed", u.emailVerifiedAt ? formatDate(u.emailVerifiedAt) : "No"], ["Phone", u.phone], ["Roles", u.roles.map((r) => ROLE_LABELS[r]).join(", ")], ["Joined", formatDate(u.createdAt)], ["Last sign-in", u.lastLoginAt && formatDateTime(u.lastLoginAt)]]} /></Panel>
        <Panel title="Activity"><Facts items={[["Listings", u._count.listings], ["Orders as buyer", u._count.ordersPlaced], ["Orders as seller", u._count.ordersReceived], ["Reviews received", u._count.reviewsReceived], ["Complaints filed", u._count.complaints], ["Reports against", u.reportsAgainst]]} /><p className="mt-4 flex flex-wrap gap-4"><Link className="text-link underline" href={`/admin/moderation?status=ALL&q=${encodeURIComponent(u.email)}`}>See listings</Link><Link className="text-link underline" href={`/admin/audit?entityId=${u.id}`}>See audit log</Link></p></Panel>
        {s && <Panel title="Seller profile"><Facts items={[["Seller name", <Link key="n" href={`/s/${s.slug}`} className="text-link underline">{s.displayName}</Link>], ["Type", s.type === "BUSINESS" ? "Business" : "Individual"], ["Legal name", s.legalName], ["GSTIN", s.gstin], ["Address", s.businessAddress], ["City", `${s.city}, ${s.state}`], ["Payout accounts", s.payoutAccounts.map((a) => `${a.provider}: ${a.status.toLowerCase()}`).join(", ")]]} /></Panel>}
      </div>
    </>
  );
}
