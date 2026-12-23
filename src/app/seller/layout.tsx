import type { ReactNode } from "react";
import { PortalShell } from "@/components/layout/portal-shell";
import { requirePage } from "@/lib/session";
import { getSellerToDo } from "@/modules/analytics/service";
export default async function Layout({ children }: { children: ReactNode }) {
  const todo = await getSellerToDo(await requirePage("/seller", "seller:portal"));
  return <PortalShell name="Selling" items={[{ href: "/seller", label: "Overview" }, { href: "/seller/listings", label: "Listings", count: todo.rejected }, { href: "/seller/requests", label: "Requests", count: todo.requests }, { href: "/seller/orders", label: "Orders", count: todo.dispatch }, { href: "/seller/messages", label: "Messages" }, { href: "/seller/reviews", label: "Reviews" }, { href: "/seller/payments", label: "Online payments" }, { href: "/seller/profile", label: "Seller profile" }]}>{children}</PortalShell>;
}
