"use client";
import { FormButton } from "@/components/ui/action";
import { TextArea } from "@/components/ui/form";
export function AnswerButtons({ id, title, online }: { id: string; title: string; online: boolean }) {
  const path = `/purchase-requests/${id}/response`;
  return (
    <>
      <FormButton size="sm" title="Accept this request" trigger="Accept" label={`Accept request for ${title}`} path={path} extra={{ accept: true }} submit="Accept request" success="Request accepted"><p>{online ? "The buyer gets 24 hours to pay online. The item is reserved until then." : "The item is reserved for this buyer and you both see each other’s phone number."}</p><TextArea name="note" label="Message to the buyer" optional rows={2} maxLength={300} /></FormButton>
      <FormButton size="sm" variant="danger" title="Decline this request" trigger="Decline" label={`Decline request for ${title}`} path={path} extra={{ accept: false }} submit="Decline request" success="Request declined"><TextArea name="note" label="Message to the buyer" optional rows={2} maxLength={300} /></FormButton>
    </>
  );
}
