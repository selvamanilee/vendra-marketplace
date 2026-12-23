import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { googleEnabled } from "@/auth";
import { LoginForm } from "@/components/account/auth-forms";
import { Narrow } from "@/components/layout/narrow";
import { first, type SearchParams } from "@/lib/load";
import { getActor } from "@/lib/session";
import { homeFor, safeRedirect } from "@/modules/identity/domain";
export const metadata: Metadata = { title: "Sign in" };
export default async function Page({ searchParams }: { searchParams: SearchParams }) {
  const [sp, actor] = await Promise.all([first(searchParams), getActor()]);
  if (actor) redirect(safeRedirect(sp.next, homeFor(actor.roles)));
  // Without a target, this page itself sends people to the right portal once they are signed in.
  const next = safeRedirect(sp.next, "/login");
  return <Narrow title="Sign in" footer={<>New here? <Link href={`/register${sp.next ? `?next=${encodeURIComponent(next)}` : ""}`} className="font-semibold text-link underline">Create an account</Link></>}><LoginForm next={next} google={googleEnabled()} error={sp.error ? (sp.code ?? "other") : undefined} /></Narrow>;
}
