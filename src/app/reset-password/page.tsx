import type { Metadata } from "next";
import { ResetForm } from "@/components/account/auth-forms";
import { Narrow } from "@/components/layout/narrow";
import { Notice } from "@/components/ui/display";
import { first, type SearchParams } from "@/lib/load";
export const metadata: Metadata = { title: "Choose a new password", referrer: "no-referrer" };
export default async function Page({ searchParams }: { searchParams: SearchParams }) {
  const { token } = await first(searchParams);
  return <Narrow title="Choose a new password">{token ? <ResetForm token={token} /> : <Notice tone="danger">This link is incomplete. Open it again from your email.</Notice>}</Narrow>;
}
