import type { ReactNode } from "react";
import { PortalShell } from "@/components/layout/portal-shell";
import { requirePage } from "@/lib/session";
export default async function Layout({ children }: { children: ReactNode }) {
  await requirePage("/buyer", "buyer:portal");
  return <PortalShell name="Buying" items={[{ href: "/buyer", label: "Overview" }, { href: "/buyer/orders", label: "Orders" }, { href: "/buyer/requests", label: "My requests" }, { href: "/buyer/messages", label: "Messages" }, { href: "/buyer/wishlist", label: "Saved items" }, { href: "/buyer/history", label: "Recently viewed" }, { href: "/buyer/addresses", label: "Addresses" }, { href: "/buyer/reviews", label: "Reviews" }]}>{children}</PortalShell>;
}
