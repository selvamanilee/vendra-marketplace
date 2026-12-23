import type { Metadata } from "next";
import { ForgotForm } from "@/components/account/auth-forms";
import { Narrow } from "@/components/layout/narrow";
export const metadata: Metadata = { title: "Reset your password" };
export default function Page() { return <Narrow title="Reset your password" intro="Enter your email and we will send you a link."><ForgotForm /></Narrow>; }
