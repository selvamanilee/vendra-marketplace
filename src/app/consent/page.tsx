import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { ConsentForm } from "@/components/account/consent-form";
import { Narrow } from "@/components/layout/narrow";
import { first, type SearchParams } from "@/lib/load";
import { getActor } from "@/lib/session";
import { safeRedirect } from "@/modules/identity/domain";
import { policySlug } from "@/modules/policies/domain";
import { pendingConsents } from "@/modules/policies/service";
export const metadata: Metadata = { title: "Review our policies" };
export default async function Page({ searchParams }: { searchParams: SearchParams }) {
  const [{ next }, actor] = await Promise.all([first(searchParams), getActor()]);
  if (!actor) redirect("/login");
  const target = safeRedirect(next, "/");
  const pending = await pendingConsents(actor.id, actor.roles);
  if (!pending.length) redirect(target);
  return <Narrow title="Review our policies" intro="These are new or have changed. Please read and accept them to continue."><ConsentForm next={target} policies={pending.map((p) => ({ id: p.id, title: p.title, version: p.version, changeNote: p.changeNote, href: `/legal/${policySlug(p.type)}` }))} /></Narrow>;
}
