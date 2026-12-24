"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { ApiForm, Check, Choices, Field, Select, TextArea, useFormState } from "@/components/ui/form";
import { toast } from "@/components/ui/toast";
import { CONDITION_HINTS, CONDITION_LABELS } from "@/config/labels";
import { api } from "@/lib/api-client";
import type { CategoryAttribute } from "@/modules/categories/schemas";
import type { ListingStatus } from "@/generated/prisma/enums";
import { MediaUploader, type Uploaded } from "./media-uploader";

type Category = { id: string; name: string; attributes: CategoryAttribute[]; children: { id: string; name: string; attributes: CategoryAttribute[] }[] };
export type ListingValues = { id: string; status: ListingStatus; title: string; description: string; categoryId: string; priceMinor: number; negotiable: boolean; condition: string; quantity: number; city: string; locality: string | null; attributes: Record<string, string | number>; allowDirect: boolean; allowOnline: boolean; media: Uploaded[] };
type Props = { categories: Category[]; cities: string[]; actorId: string; direct: boolean; canPublish: boolean; canSellOnline: boolean; defaultCity?: string; initial?: ListingValues };

export function ListingForm({ categories, cities, actorId, direct, canPublish, canSellOnline, defaultCity, initial: v }: Props) {
  const router = useRouter();
  const publish = useRef(false);
  const [media, setMedia] = useState<Uploaded[]>(v?.media ?? []);
  const [categoryId, setCategoryId] = useState(v?.categoryId ?? "");
  const leaves = categories.flatMap((c) => (c.children.length ? c.children : [c]));
  const attributes = leaves.find((c) => c.id === categoryId)?.attributes ?? [];
  const draft = !v || v.status === "DRAFT" || v.status === "REJECTED";
  async function done({ id, status }: { id: string; status: ListingStatus }) {
    if (v && draft && publish.current) {
      try { status = (await api<{ status: ListingStatus }>("POST", `/listings/${id}/actions`, { body: { action: "submit" } })).status; } catch (e) { toast((e as Error).message, "bad"); return; }
    }
    toast(status === "PENDING_REVIEW" ? "Sent for review. We will tell you when it is live." : status === "ACTIVE" ? "Your listing is live" : status === "DRAFT" && v && v.status !== "DRAFT" ? "Saved as a draft. Publish it again to have the changes reviewed." : "Saved");
    router.push("/seller/listings");
    router.refresh();
  }
  return (
    <ApiForm<{ id: string; status: ListingStatus }> action={v ? `/listings/${v.id}` : "/listings"} method={v ? "PUT" : "POST"} onDone={done} className="max-w-3xl gap-9"
      extra={(f) => ({ ...f, attributes: f.attributes ?? {}, mediaIds: media.map((m) => m.id), mediaDetails: Object.fromEntries(media.map((m) => [m.id, { view: m.view, marks: m.view === "DAMAGE" ? m.marks : [] }])), ...(!v && { submit: publish.current }) })}>
      <MediaUploader items={media} onChange={setMedia} actorId={actorId} direct={direct} />
      <section className="grid gap-5"><h2 className="text-xl">What are you selling?</h2>
        <Field name="title" label="Title" maxLength={100} defaultValue={v?.title} hint="Brand, model and the detail buyers search for." />
        <CategorySelect categories={categories} value={categoryId} onChange={setCategoryId} />
        {attributes.length > 0 && <div key={categoryId} className="grid gap-5 sm:grid-cols-2">{attributes.map((a) => { const shared = { name: `attributes.${a.key}`, label: a.unit ? `${a.label} (${a.unit})` : a.label, optional: !a.required, defaultValue: v?.attributes[a.key] }; return a.type === "select" ? <Select key={a.key} {...shared} placeholder="Choose" options={a.options.map((o) => ({ value: o, label: o }))} /> : <Field key={a.key} {...shared} type={a.type === "number" ? "number" : "text"} min={0} step="any" maxLength={80} />; })}</div>}
        <Choices name="condition" label="Condition" defaultValue={v?.condition} options={Object.entries(CONDITION_LABELS).map(([value, label]) => ({ value, label, hint: CONDITION_HINTS[value as keyof typeof CONDITION_HINTS] }))} />
        <TextArea name="description" label="Description" rows={7} maxLength={5000} defaultValue={v?.description} hint="Mention age, defects, what is included and why you are selling. Leave out phone numbers." />
      </section>
      <section className="grid gap-5"><h2 className="text-xl">Price and place</h2>
        <div className="grid gap-5 sm:grid-cols-2"><Field name="price" label="Price" prefix="₹" type="number" inputMode="decimal" min={1} step="0.01" defaultValue={v ? v.priceMinor / 100 : undefined} /><Field name="quantity" label="Quantity" type="number" min={1} max={999} defaultValue={v?.quantity || 1} /></div>
        <Check name="negotiable" label="Open to offers" hint="Buyers can propose a lower price." defaultChecked={v?.negotiable ?? true} />
        <div className="grid gap-5 sm:grid-cols-2"><Select name="city" label="City" placeholder="Choose a city" defaultValue={v?.city ?? defaultCity} options={cities.map((c) => ({ value: c, label: c }))} /><Field name="locality" label="Area" optional maxLength={80} defaultValue={v?.locality ?? ""} hint="A neighbourhood, not your address." /></div>
      </section>
      <section className="grid gap-3"><h2 className="text-xl">How can buyers pay?</h2>
        <Check name="allowDirect" label="Directly to you" hint="Cash or UPI when you meet." defaultChecked={v?.allowDirect ?? true} />
        <Check name="allowOnline" label="Online" hint={canSellOnline ? "The payment provider settles your share to your bank account." : <>Not set up yet. <Link href="/seller/payments" className="text-link underline">Set up online payments</Link></>} disabled={!canSellOnline} defaultChecked={canSellOnline && (v?.allowOnline ?? false)} />
      </section>
      {!canPublish && draft && <p className="rounded-lg bg-warn-soft px-4 py-3 text-warn">Confirm your email address before you publish. You can save a draft now. <Link href="/account" className="font-semibold underline">Send the link again</Link></p>}
      <Buttons draft={draft} canPublish={canPublish} onPick={(p) => { publish.current = p; }} />
    </ApiForm>
  );
}
function CategorySelect({ categories, value, onChange }: { categories: Category[]; value: string; onChange: (id: string) => void }) {
  const { errors, clear } = useFormState();
  return (
    <div className="grid gap-1.5"><label htmlFor="category" className="font-medium">Category</label>
      <select id="category" name="categoryId" value={value} onChange={(e) => { onChange(e.target.value); clear("categoryId"); }} aria-invalid={errors.categoryId ? true : undefined} aria-describedby={errors.categoryId ? "category-e" : undefined} className="control">
        <option value="">Choose a category</option>
        {categories.map((c) => c.children.length ? <optgroup key={c.id} label={c.name}>{c.children.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</optgroup> : <option key={c.id} value={c.id}>{c.name}</option>)}
      </select>
      {errors.categoryId && <p id="category-e" className="text-[0.95rem] text-danger">{errors.categoryId}</p>}
    </div>
  );
}
function Buttons({ draft, canPublish, onPick }: { draft: boolean; canPublish: boolean; onPick: (publish: boolean) => void }) {
  const { busy } = useFormState();
  if (!draft) return <Button type="submit" size="lg" className="justify-self-start" busy={busy} onClick={() => onPick(false)}>Save changes</Button>;
  return <div className="flex flex-wrap gap-3"><Button type="submit" size="lg" busy={busy} disabled={!canPublish} onClick={() => onPick(true)}>Publish listing</Button><Button type="submit" size="lg" variant="secondary" disabled={busy} onClick={() => onPick(false)}>Save draft</Button></div>;
}
