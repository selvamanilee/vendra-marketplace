import type { Metadata } from "next";
import { SellerForm } from "@/components/account/auth-forms";
import { LinkButton } from "@/components/ui/button";
import { PageHeader } from "@/components/ui/display";
import { cities } from "@/config/locations";
import { requirePage } from "@/lib/session";
import { getOwnSellerProfile } from "@/modules/sellers/service";
export const metadata: Metadata = { title: "Seller profile" };
export default async function Page() {
  const profile = await getOwnSellerProfile(await requirePage("/seller/profile", "seller:portal"));
  return <><PageHeader title="Seller profile"><LinkButton variant="secondary" href={`/s/${profile.slug}`}>View public page</LinkButton></PageHeader><div className="max-w-2xl"><SellerForm cities={cities.map((c) => c.name)} initial={profile} /></div></>;
}
