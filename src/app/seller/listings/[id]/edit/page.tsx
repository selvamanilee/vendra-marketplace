import type { Metadata } from "next";
import { ListingForm } from "@/components/listings/listing-form";
import { LinkButton } from "@/components/ui/button";
import { Notice, PageHeader, Status } from "@/components/ui/display";
import { listingFormProps } from "@/lib/listing-form-props";
import { load } from "@/lib/load";
import { requirePage } from "@/lib/session";
import { EDITABLE } from "@/modules/listings/domain";
import { parseMarks } from "@/modules/media/domain";
import { getOwnListing } from "@/modules/listings/service";
export const metadata: Metadata = { title: "Edit listing" };
export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const actor = await requirePage(`/seller/listings/${id}/edit`, "seller:portal");
  const l = await load(getOwnListing(actor, id));
  return (
    <>
      <PageHeader title="Edit listing" intro={<Status value={l.status} />}><LinkButton variant="secondary" href={`/l/${l.slug}`}>View listing</LinkButton></PageHeader>
      {l.rejectionReason && <Notice tone="danger" className="mb-6 max-w-3xl">Not approved: {l.rejectionReason}. Fix this and publish again.</Notice>}
      {EDITABLE.includes(l.status) ? <>
        {(l.status === "ACTIVE" || l.status === "PAUSED") && <Notice className="mb-6 max-w-3xl">Changes to the title, description, category, condition or photos are reviewed again. Price changes are not.</Notice>}
        <ListingForm {...await listingFormProps(actor)} initial={{ ...l, attributes: l.attributes as Record<string, string | number>, media: l.media.map(({ id, kind, url, width, height, view, marks }) => ({ id, kind, url, width, height, view, marks: parseMarks(marks) })) }} />
      </> : <Notice tone="warn" className="max-w-3xl">This item is {l.status === "SOLD" ? "sold" : "reserved for a buyer"}, so it cannot be edited.</Notice>}
    </>
  );
}
