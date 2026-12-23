import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Narrow } from "@/components/layout/narrow";
import { getActor } from "@/lib/session";
import { homeFor } from "@/modules/identity/domain";
export const metadata: Metadata = { title: "Create an account" };
export default async function Page() {
  const actor = await getActor();
  if (actor) redirect(homeFor(actor.roles));
  const card = "block rounded-xl border border-line bg-surface p-6 transition-colors hover:border-leaf";
  return (
    <Narrow title="What brings you here?" intro="One account does both. You can add the other later." footer={<>Already have an account? <Link href="/login" className="font-semibold text-link underline">Sign in</Link></>}>
      <div className="grid gap-4"><Link href="/register/buyer" className={card}><span className="block text-xl font-semibold">I want to buy</span><span className="text-muted">Save items, message sellers, make offers and track orders.</span></Link><Link href="/register/seller" className={card}><span className="block text-xl font-semibold">I want to sell</span><span className="text-muted">List items, answer buyers and see how your listings do.</span></Link></div>
    </Narrow>
  );
}
