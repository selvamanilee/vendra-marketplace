"use client";
import { ActionButton, FormButton } from "@/components/ui/action";
import { ApiForm, Field, Submit, TextArea, useFormState } from "@/components/ui/form";
import { formatMoney } from "@/lib/money";
import type { OrderAction, OrderParty } from "@/modules/orders/domain";

export function OrderActions({ id, actions, party, online, paid, delivery }: { id: string; actions: OrderAction[]; party: OrderParty; online: boolean; paid: boolean; delivery: boolean }) {
  const path = `/orders/${id}/actions`;
  return (
    <div className="flex flex-wrap gap-3">
      {actions.includes("dispatch") && <FormButton title={delivery ? "Mark as shipped" : "Mark as handed over"} trigger={delivery ? "Mark as shipped" : "Mark as handed over"} path={path} extra={{ action: "dispatch" }} submit="Save" success="Buyer notified"><Field name="note" label={delivery ? "Courier and tracking number" : "Note for the buyer"} optional maxLength={300} /></FormButton>}
      {actions.includes("complete") && <ActionButton path={path} body={{ action: "complete" }} success="Order complete" confirm={{ title: "Do you have the item?", body: "Confirm only after you have checked it. This closes the order.", action: "Yes, I have it" }}>I have the item</ActionButton>}
      {actions.includes("mark-paid") && <ActionButton variant="secondary" path={path} body={{ action: "mark-paid" }} success="Payment recorded" confirm={{ title: "Did you receive the money?", body: "Check your bank or UPI app, not a screenshot from the buyer.", action: "Yes, I was paid" }}>I was paid</ActionButton>}
      {actions.includes("cancel") && <FormButton variant="danger" title="Cancel this order" trigger="Cancel order" path={path} extra={{ action: "cancel" }} submit="Cancel order" success="Order cancelled"><p>{online && paid ? "The full payment goes back to the buyer. Banks usually take 5 to 7 working days." : party === "seller" ? "The item goes back on sale." : "The seller can sell the item to someone else."}</p><TextArea name="note" label="Reason" rows={3} maxLength={300} /></FormButton>}
    </div>
  );
}

export function RefundButton({ orderId, leftMinor, currency }: { orderId: string; leftMinor: number; currency: string }) {
  return (
    <FormButton variant="secondary" title="Refund the buyer" trigger="Refund buyer" path={`/orders/${orderId}/refunds`} idempotent submit="Send refund" success="Refund started">
      <Field name="amount" label="Amount" optional prefix="₹" type="number" step="0.01" min={1} max={leftMinor / 100} hint={`Leave empty to refund all ${formatMoney(leftMinor, currency)}. The money comes back out of your settlement.`} />
      <TextArea name="reason" label="Reason" rows={3} maxLength={300} />
    </FormButton>
  );
}

function StarChoice() {
  const { errors } = useFormState();
  return (
    <fieldset><legend className="mb-1 font-medium">Rating</legend>
      <div className="flex flex-wrap gap-2">{[1, 2, 3, 4, 5].map((n) => <label key={n} className="flex min-h-11 cursor-pointer items-center gap-1 rounded-lg border border-line px-3 has-checked:border-leaf has-checked:bg-good-soft has-focus-visible:outline-3"><input type="radio" name="rating" value={n} className="sr-only" />{n} <span aria-hidden className="text-[#c98500] dark:text-marigold">★</span><span className="sr-only">out of 5</span></label>)}</div>
      {errors.rating && <p role="alert" className="mt-1 text-danger">{errors.rating}</p>}
    </fieldset>
  );
}
export function ReviewForm({ orderId, who }: { orderId: string; who: string }) {
  return <ApiForm action={`/orders/${orderId}/reviews`} success="Review posted"><StarChoice /><TextArea name="comment" label={`How was it with ${who}?`} optional rows={3} maxLength={1000} /><Submit>Post review</Submit></ApiForm>;
}
