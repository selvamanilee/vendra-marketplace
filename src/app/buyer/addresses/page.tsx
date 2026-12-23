import type { Metadata } from "next";
import { AddressButton } from "@/components/account/address-form";
import { ActionButton } from "@/components/ui/action";
import { Badge, Empty, PageHeader } from "@/components/ui/display";
import { states } from "@/config/locations";
import { requirePage } from "@/lib/session";
import { listAddresses } from "@/modules/addresses/service";
export const metadata: Metadata = { title: "Addresses" };
export default async function Page() {
  const actor = await requirePage("/buyer/addresses", "buyer:portal");
  const list = await listAddresses(actor);
  return (
    <>
      <PageHeader title="Addresses" intro="A seller sees an address only after your order is confirmed."><AddressButton states={states} name={actor.name} phone={actor.phone} /></PageHeader>
      {list.length ? <ul className="grid gap-4 sm:grid-cols-2">{list.map((a) => (
        <li key={a.id} className="rounded-xl border border-line bg-surface p-5"><div className="mb-2 flex items-center gap-2"><h2 className="text-lg">{a.label}</h2>{a.isDefault && <Badge tone="good">Used first</Badge>}</div><p>{a.recipient}<br />{a.line1}{a.line2 && `, ${a.line2}`}<br />{a.city}, {a.state} {a.pincode}<br />{a.phone}</p>
          <div className="mt-4 flex gap-3"><AddressButton key={a.updatedAt.toISOString()} address={a} states={states} /><ActionButton size="sm" variant="danger" path={`/me/addresses/${a.id}`} method="DELETE" success="Address deleted" confirm={{ title: `Delete “${a.label}”?`, body: "Orders you already placed keep their address.", action: "Delete address" }}>Delete</ActionButton></div></li>
      ))}</ul> : <Empty title="No addresses yet">Add one so sellers can ship to you.</Empty>}
    </>
  );
}
