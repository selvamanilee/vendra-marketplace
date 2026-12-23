import type { Metadata } from "next";
import { ListingForm } from "@/components/listings/listing-form";
import { PageHeader } from "@/components/ui/display";
import { listingFormProps } from "@/lib/listing-form-props";
import { requirePage } from "@/lib/session";
export const metadata: Metadata = { title: "Add a listing" };
export default async function Page() {
  const actor = await requirePage("/seller/listings/new", "seller:portal");
  return <><PageHeader title="Add a listing" /><ListingForm {...await listingFormProps(actor)} /></>;
}
