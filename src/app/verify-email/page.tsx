import type { Metadata } from "next";
import { VerifyForm } from "@/components/account/auth-forms";
import { Narrow } from "@/components/layout/narrow";
import { Notice } from "@/components/ui/display";
import { first, type SearchParams } from "@/lib/load";
export const metadata: Metadata = { title: "Confirm your email address", referrer: "no-referrer" };
export default async function Page({ searchParams }: { searchParams: SearchParams }) {
  const { token } = await first(searchParams);
  return <Narrow title="Confirm your email address">{token ? <VerifyForm token={token} /> : <Notice tone="danger">This link is incomplete. Open it again from your email.</Notice>}</Narrow>;
}
