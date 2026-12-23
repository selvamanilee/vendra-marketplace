import type { ReactNode } from "react";
import { PortalShell } from "@/components/layout/portal-shell";
import { requirePage } from "@/lib/session";
import { getAdminQueues } from "@/modules/analytics/service";
import { can, type Permission } from "@/modules/identity/domain";
export default async function Layout({ children }: { children: ReactNode }) {
  const actor = await requirePage("/admin", "admin:portal");
  const q = await getAdminQueues(actor);
  const items: { href: string; label: string; count?: number; needs?: Permission }[] = [
    { href: "/admin", label: "Overview" }, { href: "/admin/moderation", label: "Listings", count: q.moderation }, { href: "/admin/reports", label: "Reports", count: q.reports }, { href: "/admin/complaints", label: "Complaints", count: q.complaints }, { href: "/admin/reviews", label: "Reviews" },
    { href: "/admin/users", label: "People", needs: "admin:users" }, { href: "/admin/orders", label: "Orders", needs: "admin:orders" }, { href: "/admin/payments", label: "Payments", count: q.refunds + q.mismatched, needs: "admin:payments" }, { href: "/admin/payouts", label: "Payout accounts", count: q.payouts, needs: "admin:payments" },
    { href: "/admin/categories", label: "Categories", needs: "admin:catalogue" }, { href: "/admin/policies", label: "Policies", needs: "admin:policies" }, { href: "/admin/settings", label: "Settings", needs: "admin:settings" }, { href: "/admin/audit", label: "Audit log", needs: "admin:audit" },
  ];
  return <PortalShell name="Administration" items={items.filter((i) => !i.needs || can(actor, i.needs))}>{children}</PortalShell>;
}
