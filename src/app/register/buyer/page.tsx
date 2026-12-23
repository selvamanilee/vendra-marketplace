import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { RegisterForm } from "@/components/account/auth-forms";
import { Narrow } from "@/components/layout/narrow";
import { getActor } from "@/lib/session";
export const metadata: Metadata = { title: "Create a buyer account" };
export default async function Page() {
  if (await getActor()) redirect("/buyer");
  return <Narrow title="Create a buyer account" footer={<>Already have an account? <Link href="/login" className="font-semibold text-link underline">Sign in</Link></>}><RegisterForm next="/buyer" /></Narrow>;
}
