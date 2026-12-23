"use client";
import { useState } from "react";
import { ActionButton, FormButton } from "@/components/ui/action";
import { Button } from "@/components/ui/button";
import { ApiForm, Check, Choices, Field, Select, Submit, TextArea, useFormState } from "@/components/ui/form";
import { Prose } from "@/components/ui/markdown";
import { CATEGORY_ICONS, type CategoryAttribute } from "@/modules/categories/schemas";
import type { Settings } from "@/modules/settings/schemas";

export function ModerationButtons({ id, status, title }: { id: string; status: string; title: string }) {
  const path = `/admin/listings/${id}/moderation`;
  const removable = ["PENDING_REVIEW", "ACTIVE", "PAUSED", "EXPIRED", "REJECTED"].includes(status);
  return (
    <div className="flex flex-wrap gap-2">
      {status === "PENDING_REVIEW" && <><ActionButton size="sm" path={path} body={{ decision: "APPROVED" }} success="Listing approved" label={`Approve ${title}`}>Approve</ActionButton><FormButton size="sm" variant="secondary" title="Send back to the seller" trigger="Send back" label={`Send back ${title}`} path={path} extra={{ decision: "REJECTED" }} submit="Send back" success="Seller notified"><TextArea name="reason" label="What must change?" hint="The seller reads this." rows={3} maxLength={500} /></FormButton></>}
      {removable && <FormButton size="sm" variant="danger" title="Remove this listing" trigger="Remove" label={`Remove ${title}`} path={path} extra={{ decision: "REMOVED" }} submit="Remove listing" success="Listing removed"><TextArea name="reason" label="Reason" hint="The seller reads this." rows={3} maxLength={500} /></FormButton>}
      {status === "REMOVED" && <ActionButton size="sm" variant="secondary" path={path} body={{ decision: "RESTORED" }} success="Back in review">Restore to review</ActionButton>}
    </div>
  );
}

export function UserActions({ id, name, status, roles }: { id: string; name: string; status: string; roles: string[] }) {
  if (status === "DELETED") return null;
  const role = (r: "MODERATOR" | "ADMIN", label: string) => { const has = roles.includes(r); return <ActionButton variant="secondary" path={`/admin/users/${id}/roles`} body={{ role: r, granted: !has }} success="Role updated" confirm={{ title: has ? `Remove the ${label} role?` : `Make ${name} ${label === "administrator" ? "an" : "a"} ${label}?`, body: r === "ADMIN" ? "Administrators can see all orders and personal data, change policies and move refunds." : "Moderators review listings, reports and complaints.", action: has ? "Remove role" : "Grant role" }}>{has ? `Remove ${label} role` : `Make ${label}`}</ActionButton>; };
  return (
    <div className="flex flex-wrap gap-3">
      {status === "ACTIVE" ? <FormButton variant="danger" title={`Suspend ${name}`} trigger="Suspend" path={`/admin/users/${id}/status`} extra={{ status: "SUSPENDED" }} submit="Suspend account" success="Account suspended"><p>They are signed out everywhere and their listings are hidden. Open orders stay open.</p><TextArea name="reason" label="Reason" rows={3} maxLength={300} /></FormButton> : <ActionButton path={`/admin/users/${id}/status`} body={{ status: "ACTIVE" }} success="Account restored">Restore account</ActionButton>}
      {role("MODERATOR", "moderator")}{role("ADMIN", "administrator")}
    </div>
  );
}

export function PayoutReview({ id, status, accountId, provider }: { id: string; status: string; accountId: string | null; provider: string }) {
  const path = `/admin/payout-accounts/${id}`;
  return (
    <div className="flex flex-wrap gap-2">
      <FormButton size="sm" title="Connect this account" trigger={status === "ACTIVE" ? "Change account" : "Connect"} path={path} extra={{ status: "ACTIVE" }} submit="Connect account" success="Seller can accept online payments"><p>First create the account in the {provider} dashboard and wait until the provider has verified the seller.</p><Field name="providerAccountId" label={provider === "Razorpay" ? "Linked account ID (acc_…)" : "Vendor ID"} defaultValue={accountId ?? ""} hint="Payments settle to this account. Check it twice." /><Field name="note" label="Note for the seller" optional /></FormButton>
      {status !== "REJECTED" && status !== "DISABLED" && <FormButton size="sm" variant="danger" title={status === "ACTIVE" ? "Disable online payments" : "Reject this request"} trigger={status === "ACTIVE" ? "Disable" : "Reject"} path={path} extra={{ status: status === "ACTIVE" ? "DISABLED" : "REJECTED" }} submit={status === "ACTIVE" ? "Disable account" : "Reject request"} success="Seller notified"><TextArea name="note" label="Reason" hint="The seller reads this." rows={3} maxLength={300} /></FormButton>}
    </div>
  );
}

export function ReportActions({ id }: { id: string }) {
  const path = `/admin/reports/${id}`;
  return (
    <div className="flex flex-wrap gap-2">
      <FormButton size="sm" title="Close: action taken" trigger="Action taken" path={path} extra={{ status: "RESOLVED" }} submit="Close report" success="Report closed"><TextArea name="resolution" label="What did you do?" hint="Kept in the record. The reporter is told only that action was taken." rows={3} /></FormButton>
      <FormButton size="sm" variant="secondary" title="Close: no problem found" trigger="No problem found" path={path} extra={{ status: "DISMISSED" }} submit="Close report" success="Report closed"><TextArea name="resolution" label="Why is it fine?" rows={3} /></FormButton>
    </div>
  );
}

export function ComplaintReply({ id }: { id: string }) {
  const [internal, setInternal] = useState(false);
  return (
    <ApiForm action={`/admin/complaints/${id}`} reset success={internal ? "Note saved" : "Reply sent"} onDone={() => setInternal(false)} extra={(v) => ({ body: v.body, isInternal: v.kind === "note", ...(v.kind === "reply" && v.status ? { status: v.status } : {}) })}>
      <Choices name="kind" label="What are you writing?" defaultValue="reply" onChange={(v) => setInternal(v === "note")} options={[{ value: "reply", label: "Reply", hint: "Emailed to the person" }, { value: "note", label: "Internal note", hint: "Only staff see this" }]} />
      <TextArea name="body" label={internal ? "Note" : "Reply"} rows={5} />
      {!internal && <Select name="status" label="After sending" options={[{ value: "IN_REVIEW", label: "Keep it open" }, { value: "RESOLVED", label: "Close as resolved" }, { value: "DISMISSED", label: "Close without action" }]} />}
      <Submit>{internal ? "Save note" : "Send reply"}</Submit>
    </ApiForm>
  );
}

type Cat = { id: string; name: string; slug: string; description: string | null; icon: string; parentId: string | null; position: number; isActive: boolean; attributes: CategoryAttribute[] };
export function CategoryButton({ category: c, parents }: { category?: Cat; parents: { id: string; name: string }[] }) {
  return (
    <FormButton key={c ? JSON.stringify(c) : "new"} wide size={c ? "sm" : "md"} variant={c ? "secondary" : "primary"} title={c ? `Edit ${c.name}` : "Add a category"} trigger={c ? "Edit" : "Add category"} label={c ? `Edit ${c.name}` : undefined} path={c ? `/admin/categories/${c.id}` : "/admin/categories"} method={c ? "PUT" : "POST"} submit="Save category" success="Category saved">
      <CategoryFields category={c} parents={parents} />
    </FormButton>
  );
}
function CategoryFields({ category: c, parents }: { category?: Cat; parents: { id: string; name: string }[] }) {
  const [attributes, setAttributes] = useState(c?.attributes ?? []);
  const { errors } = useFormState();
  const edit = (i: number, patch: Partial<CategoryAttribute>) => setAttributes((a) => a.map((x, n) => (n === i ? { ...x, ...patch } : x)));
  const problem = Object.entries(errors).find(([k]) => k.startsWith("attributes"));
  return (
    <>
      <div className="grid gap-5 sm:grid-cols-2"><Field name="name" label="Name" defaultValue={c?.name} /><Field name="slug" label="Web address" defaultValue={c?.slug} hint="Lowercase letters, digits and hyphens" /></div>
      <Field name="description" label="Description" optional defaultValue={c?.description ?? ""} />
      <div className="grid gap-5 sm:grid-cols-3"><Select name="parentId" label="Inside" defaultValue={c?.parentId ?? ""} placeholder="Top level" options={parents.filter((p) => p.id !== c?.id).map((p) => ({ value: p.id, label: p.name }))} /><Select name="icon" label="Icon" defaultValue={c?.icon ?? "package"} options={CATEGORY_ICONS.map((i) => ({ value: i, label: i }))} /><Field name="position" label="Order" type="number" min={0} defaultValue={c?.position ?? 0} /></div>
      <Check name="isActive" label="Show this category" defaultChecked={c?.isActive ?? true} />
      <fieldset className="grid gap-4"><legend className="mb-2 text-lg font-semibold">Details sellers fill in</legend>
        {attributes.map((a, i) => (
          <div key={i} className="grid gap-3 rounded-lg bg-sunken p-4 sm:grid-cols-3">
            {([["label", "Label"], ["key", "Key"], ["unit", "Unit"]] as const).map(([k, l]) => <label key={k}>{l}<input className="control" value={a[k] ?? ""} onChange={(e) => edit(i, { [k]: e.target.value })} /></label>)}
            <label>Type<select className="control" value={a.type} onChange={(e) => edit(i, { type: e.target.value as CategoryAttribute["type"] })}><option value="text">Text</option><option value="number">Number</option><option value="select">Choice list</option></select></label>
            {a.type === "select" && <label className="sm:col-span-2">Choices, separated by commas<input className="control" defaultValue={a.options.join(", ")} onBlur={(e) => edit(i, { options: e.target.value.split(",").map((o) => o.trim()).filter(Boolean) })} /></label>}
            <div className="flex flex-wrap items-center gap-4 sm:col-span-3"><label className="flex items-center gap-2"><input type="checkbox" className="size-5 accent-[var(--leaf)]" checked={a.required} onChange={(e) => edit(i, { required: e.target.checked })} />Required</label><label className="flex items-center gap-2"><input type="checkbox" className="size-5 accent-[var(--leaf)]" checked={a.filterable} onChange={(e) => edit(i, { filterable: e.target.checked })} />Search filter</label><Button size="sm" variant="danger" onClick={() => setAttributes((x) => x.filter((_, n) => n !== i))}>Remove detail</Button></div>
          </div>
        ))}
        <Button variant="secondary" className="justify-self-start" onClick={() => setAttributes((a) => [...a, { key: `detail${a.length + 1}`, label: "", type: "text", options: [], required: false, filterable: false }])}>Add a detail</Button>
        {problem && <p role="alert" className="text-danger">{problem[1]}</p>}
      </fieldset>
      <JsonField name="attributes" value={attributes.map(({ unit, ...a }) => ({ ...a, ...(unit ? { unit } : {}) }))} />
    </>
  );
}
/** Carries structured state through the shared form, which reads named controls. */
function JsonField({ name, value }: { name: string; value: unknown }) { return <input type="hidden" name={`${name}#json`} value={JSON.stringify(value)} />; }

export function PolicyEditor({ types, initial }: { types?: { value: string; label: string }[]; initial?: { id: string; title: string; body: string; changeNote: string | null; requiresConsent: boolean } }) {
  const [body, setBody] = useState(initial?.body ?? "");
  const [preview, setPreview] = useState(false);
  return (
    <ApiForm<{ id: string }> action={initial ? `/admin/policies/${initial.id}` : "/admin/policies"} method={initial ? "PUT" : "POST"} success="Draft saved" redirectTo={initial ? undefined : (p) => `/admin/policies/${p.id}`}>
      {types && <Select name="type" label="Policy" options={types} />}
      <Field name="title" label="Title" defaultValue={initial?.title} />
      <div>
        <div className="mb-2 flex justify-end"><Button size="sm" variant="secondary" onClick={() => setPreview(!preview)}>{preview ? "Edit text" : "Preview"}</Button></div>
        {preview && <div className="rounded-lg border border-line p-5"><Prose>{body}</Prose></div>}
        <TextArea name="body" label="Text" rows={22} value={body} onChange={(e) => setBody(e.target.value)} hint="Markdown. {{brand}}, {{officerName}} and similar fill in from Settings." fieldClass={preview ? "hidden" : undefined} />
      </div>
      <TextArea name="changeNote" label="What changed" optional rows={2} defaultValue={initial?.changeNote ?? ""} hint="Members see this when they are asked to accept." />
      <Check name="requiresConsent" label="Members must accept this version" hint="Everyone it applies to is asked the next time they use the site." defaultChecked={initial?.requiresConsent} />
      <Submit>Save draft</Submit>
    </ApiForm>
  );
}

export function SettingsForms({ settings: s }: { settings: Settings }) {
  const card = "rounded-xl border border-line bg-surface p-5";
  return (
    <div className="grid max-w-3xl gap-6">
      <section className={card}><h2 className="mb-4 text-lg">Listing review</h2><ApiForm action="/admin/settings/moderation" method="PUT" success="Settings saved" extra={(v) => ({ mode: v.mode, blockedKeywords: String(v.blockedKeywords).split(/[\n,]/).map((k) => k.trim()).filter(Boolean) })}><Choices name="mode" label="Who reviews new listings?" defaultValue={s.moderation.mode} options={[{ value: "ALL", label: "A person, always", hint: "Nothing goes live unseen" }, { value: "FLAGGED_ONLY", label: "A person, if flagged", hint: "Clean listings go live at once" }]} /><TextArea name="blockedKeywords" label="Words that flag a listing" rows={6} defaultValue={s.moderation.blockedKeywords.join(", ")} hint="Separate with commas. Flagged listings always wait for a person." /><Submit>Save review settings</Submit></ApiForm></section>
      <section className={card}><h2 className="mb-4 text-lg">Orders and payments</h2><ApiForm action="/admin/settings/commerce" method="PUT" success="Settings saved" extra={(v) => ({ ...v, feePercent: undefined, platformFeeBps: Math.round(Number(v.feePercent) * 100) })}><Check name="onlinePaymentsEnabled" label="Allow online payments" defaultChecked={s.commerce.onlinePaymentsEnabled} /><div className="grid gap-5 sm:grid-cols-2">
        <Select name="preferredProvider" label="First choice of provider" defaultValue={s.commerce.preferredProvider} options={[{ value: "RAZORPAY", label: "Razorpay" }, { value: "CASHFREE", label: "Cashfree" }]} /><Field name="feePercent" label="Platform fee (%)" type="number" min={0} max={30} step="0.01" defaultValue={s.commerce.platformFeeBps / 100} hint="Online orders only" />
        <Field name="requestExpiryHours" label="Hours to answer a request" type="number" defaultValue={s.commerce.requestExpiryHours} /><Field name="paymentWindowMinutes" label="Minutes to pay" type="number" min={20} defaultValue={s.commerce.paymentWindowMinutes} /><Field name="autoCompleteDays" label="Days until a sent order completes itself" type="number" defaultValue={s.commerce.autoCompleteDays} /><Field name="listingLifetimeDays" label="Days a listing stays live" type="number" defaultValue={s.commerce.listingLifetimeDays} /></div><Submit>Save order settings</Submit></ApiForm></section>
      <section className={card}><h2 className="mb-4 text-lg">Grievance officer</h2><ApiForm action="/admin/settings/grievance" method="PUT" success="Settings saved"><p className="text-muted">Shown in the grievance policy. Confirm the deadlines with your legal counsel.</p><div className="grid gap-5 sm:grid-cols-2"><Field name="officerName" label="Name" defaultValue={s.grievance.officerName} /><Field name="officerEmail" label="Email" type="email" defaultValue={s.grievance.officerEmail} /><Field name="officerPhone" label="Phone" defaultValue={s.grievance.officerPhone} /><Field name="officeAddress" label="Address" defaultValue={s.grievance.officeAddress} /><Field name="acknowledgeHours" label="Hours to reply first" type="number" defaultValue={s.grievance.acknowledgeHours} /><Field name="resolveDays" label="Days to resolve" type="number" defaultValue={s.grievance.resolveDays} /></div><Submit>Save grievance details</Submit></ApiForm></section>
      <section className={card}><h2 className="mb-4 text-lg">Company</h2><ApiForm action="/admin/settings/business" method="PUT" success="Settings saved"><p className="text-muted">Shown in the footer and in the policies.</p><Field name="legalName" label="Registered name" defaultValue={s.business.legalName} /><Field name="registeredAddress" label="Registered address" defaultValue={s.business.registeredAddress} /><Field name="registrationNumber" label="Registration number" defaultValue={s.business.registrationNumber} /><Submit>Save company details</Submit></ApiForm></section>
    </div>
  );
}
