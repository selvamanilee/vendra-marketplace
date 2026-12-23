"use client";
import { FormButton } from "@/components/ui/action";
import { Check, Field, Select } from "@/components/ui/form";
type Address = { id: string; label: string; recipient: string; phone: string; line1: string; line2: string | null; city: string; state: string; pincode: string; isDefault: boolean };
export function AddressButton({ address: a, states, name, phone }: { address?: Address; states: string[]; name?: string; phone?: string | null }) {
  return (
    <FormButton title={a ? "Edit address" : "Add an address"} trigger={a ? "Edit" : "Add address"} size={a ? "sm" : "md"} variant={a ? "secondary" : "primary"} path={a ? `/me/addresses/${a.id}` : "/me/addresses"} method={a ? "PUT" : "POST"} submit="Save address" success="Address saved">
      <Field name="label" label="Name for this address" defaultValue={a?.label ?? "Home"} maxLength={30} />
      <div className="grid gap-5 sm:grid-cols-2"><Field name="recipient" label="Who receives it" autoComplete="name" defaultValue={a?.recipient ?? name} /><Field name="phone" label="Mobile number" type="tel" autoComplete="tel-national" defaultValue={a?.phone ?? phone ?? ""} /></div>
      <Field name="line1" label="House number and street" autoComplete="address-line1" defaultValue={a?.line1} /><Field name="line2" label="Area or landmark" optional autoComplete="address-line2" defaultValue={a?.line2 ?? ""} />
      <div className="grid gap-5 sm:grid-cols-2"><Field name="city" label="City" autoComplete="address-level2" defaultValue={a?.city} /><Field name="pincode" label="PIN code" inputMode="numeric" autoComplete="postal-code" maxLength={6} defaultValue={a?.pincode} /></div>
      <Select name="state" label="State" placeholder="Choose a state" defaultValue={a?.state} options={states.map((s) => ({ value: s, label: s }))} />
      <Check name="isDefault" label="Use this address first" defaultChecked={a?.isDefault} />
    </FormButton>
  );
}
