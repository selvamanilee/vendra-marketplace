import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { RegisterForm, SellerForm } from "@/components/account/auth-forms";
import { Narrow } from "@/components/layout/narrow";
import { cities } from "@/config/locations";
import { getActor } from "@/lib/session";
import { can } from "@/modules/identity/domain";
import { pendingConsents } from "@/modules/policies/service";
export const metadata: Metadata = { title: "Start selling" };
export default async function Page() {
  const actor = await getActor();
  if (can(actor, "seller:portal")) redirect("/seller");
  if (!actor) return <Narrow title="Start selling" intro="First create your account. Then tell buyers who they are dealing with." footer={<>Already have an account? <Link href="/login?next=/register/seller" className="font-semibold text-link underline">Sign in</Link></>}><RegisterForm next="/register/seller" /></Narrow>;
  if ((await pendingConsents(actor.id, actor.roles)).length) redirect("/consent?next=/register/seller");
  return <Narrow title="Set up your seller profile" intro="This is what buyers see beside your listings."><SellerForm cities={cities.map((c) => c.name)} suggested={actor.name} /></Narrow>;
}
