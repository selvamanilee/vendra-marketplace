import type { ReactNode } from "react";
import { PortalShell } from "@/components/layout/portal-shell";
import { requireSignIn } from "@/lib/session";
import { getUnreadCounts } from "@/modules/notifications/service";
export default async function Layout({ children }: { children: ReactNode }) {
  const actor = await requireSignIn("/account");
  const { notifications } = await getUnreadCounts(actor.id);
  return <PortalShell name="Account" items={[{ href: "/account", label: "Settings" }, { href: "/account/notifications", label: "Notifications", count: notifications }, { href: "/account/reports", label: "Reports and complaints" }]}>{children}</PortalShell>;
}
