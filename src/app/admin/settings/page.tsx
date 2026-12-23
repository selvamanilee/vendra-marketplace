import type { Metadata } from "next";
import { SettingsForms } from "@/components/admin/forms";
import { PageHeader } from "@/components/ui/display";
import { requirePage } from "@/lib/session";
import { getAllSettings } from "@/modules/settings/service";
export const metadata: Metadata = { title: "Settings" };
export default async function Page() { return <><PageHeader title="Settings" intro="Every change is recorded in the audit log." /><SettingsForms settings={await getAllSettings(await requirePage("/admin/settings", "admin:settings"))} /></>; }
