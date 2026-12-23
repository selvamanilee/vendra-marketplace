import type { Metadata } from "next";
import { DeleteAccountForm, ExportButton } from "@/components/account/settings";
import { PageHeader, Panel } from "@/components/ui/display";
import { requireSignIn } from "@/lib/session";
import { hasPassword } from "@/modules/identity/service";
export const metadata: Metadata = { title: "Delete your account" };
/** Reachable without accepting new policies, so declining them never traps anyone. */
export default async function Page() {
  const actor = await requireSignIn("/account/delete");
  return <><PageHeader title="Delete your account" intro="You cannot undo this. Finish or cancel open orders first." /><div className="grid max-w-xl gap-6"><Panel title="Take your data with you"><ExportButton /></Panel><Panel title="Delete"><DeleteAccountForm hasPassword={await hasPassword(actor.id)} /></Panel></div></>;
}
