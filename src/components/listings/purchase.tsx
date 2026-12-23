"use client";
import { MessageCircle } from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useState } from "react";
import { FormButton } from "@/components/ui/action";
import { Button, LinkButton } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { ApiForm, Choices, Field, Select, Submit, TextArea } from "@/components/ui/form";
import { FULFILMENT_LABELS, METHOD_LABELS } from "@/config/labels";
import { formatMoney } from "@/lib/money";

type Listing = { id: string; title: string; priceMinor: number; currency: string; quantity: number; negotiable: boolean; allowDirect: boolean };
type Props = { listing: Listing; online: boolean; addresses: { id: string; label: string; line: string }[]; viewer: "guest" | "unverified" | "member" | "no-buyer" };

function Fulfilment({ addresses }: { addresses: Props["addresses"] }) {
  const [how, setHow] = useState("MEETUP");
  return (
    <>
      <Choices name="fulfilment" label="How will you get it?" defaultValue="MEETUP" onChange={setHow} options={[{ value: "MEETUP", label: FULFILMENT_LABELS.MEETUP, hint: "Agree a place with the seller" }, { value: "DELIVERY", label: FULFILMENT_LABELS.DELIVERY, hint: "The seller ships it to you" }]} />
      {how === "DELIVERY" && (addresses.length ? <Select name="addressId" label="Deliver to" options={addresses.map((a) => ({ value: a.id, label: `${a.label}: ${a.line}` }))} hint="The seller sees this only after the order is confirmed." />
        : <p className="rounded-lg bg-warn-soft px-4 py-3 text-warn">Add a delivery address first. <Link href="/buyer/addresses" className="font-semibold underline">Add address</Link></p>)}
    </>
  );
}

export function PurchasePanel({ listing, online, addresses, viewer }: Props) {
  const path = usePathname();
  const router = useRouter();
  const [dialog, setDialog] = useState<"buy" | "request" | null>(null);
  const price = formatMoney(listing.priceMinor, listing.currency);
  if (viewer === "guest") return <LinkButton size="lg" className="w-full" href={`/login?next=${encodeURIComponent(path)}`}>Sign in to buy or message</LinkButton>;
  if (viewer === "no-buyer") return <LinkButton size="lg" className="w-full" href="/account?enable=buying">Turn on buying</LinkButton>;
  if (viewer === "unverified") return <p className="rounded-lg bg-warn-soft px-4 py-3 text-warn">Confirm your email address to buy or message. <Link href="/account" className="font-semibold underline">Send the link again</Link></p>;
  const quantity = listing.quantity > 1 && <Field name="quantity" label="Quantity" type="number" min={1} max={listing.quantity} defaultValue={1} hint={`${listing.quantity} available`} />;
  return (
    <div className="grid gap-3">
      {online && <Button size="lg" onClick={() => setDialog("buy")}>Buy now for {price}</Button>}
      <Button size="lg" variant={online ? "secondary" : "primary"} onClick={() => setDialog("request")}>{listing.negotiable ? "Make an offer" : "Ask to buy"}</Button>
      <FormButton title="Message the seller" trigger={<><MessageCircle aria-hidden className="size-5" />Message the seller</>} variant="secondary" size="lg" path="/conversations" extra={{ listingId: listing.id }} submit="Send message" success="Message sent" redirectTo="/buyer/messages">
        <TextArea name="body" label="Your message" required maxLength={2000} defaultValue="Hello, is this still available?" hint="Keep talks and payments here until you are ready to meet. Never share an OTP." />
      </FormButton>

      <Dialog open={dialog === "buy"} onClose={() => setDialog(null)} title="Buy now">
        <ApiForm<{ id: string }> action="/orders" idempotent extra={{ listingId: listing.id }} redirectTo={(o) => `/buyer/orders/${o.id}?pay=1`}>
          <p>You pay {price}{listing.quantity > 1 ? " each" : ""} through a licensed payment provider. We hold the item for you while you pay.</p>
          {quantity}<Fulfilment addresses={addresses} />
          <Submit size="lg">Continue to payment</Submit>
        </ApiForm>
      </Dialog>
      <Dialog open={dialog === "request"} onClose={() => setDialog(null)} title={listing.negotiable ? "Make an offer" : "Ask to buy"}>
        <ApiForm action="/purchase-requests" idempotent extra={{ listingId: listing.id }} success="Request sent" onDone={() => { setDialog(null); router.push("/buyer/requests"); }}>
          <Field name="offer" label={listing.quantity > 1 ? "Your price for each" : "Your price"} prefix="₹" type="number" inputMode="decimal" min={1} step="any" defaultValue={listing.priceMinor / 100} readOnly={!listing.negotiable} hint={listing.negotiable ? `The seller asks ${price}` : "This price is fixed"} />
          {quantity}
          <Choices name="paymentMethod" label="How will you pay?" defaultValue={listing.allowDirect ? "DIRECT" : "ONLINE"} options={[
            { value: "DIRECT", label: METHOD_LABELS.DIRECT, hint: listing.allowDirect ? "Cash or UPI when you meet. We cannot refund this." : "Not accepted by this seller", disabled: !listing.allowDirect },
            { value: "ONLINE", label: METHOD_LABELS.ONLINE, hint: online ? "Through a licensed provider, after the seller accepts" : "Not accepted by this seller", disabled: !online },
          ]} />
          <Fulfilment addresses={addresses} />
          <TextArea name="note" label="Note to the seller" optional rows={3} maxLength={500} />
          <Submit size="lg">Send request</Submit>
        </ApiForm>
      </Dialog>
    </div>
  );
}
