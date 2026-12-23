import { route } from "@/lib/http";
import { listingSchema } from "@/modules/listings/schemas";
import { getOwnListing, updateListing } from "@/modules/listings/service";

export const GET = route({ auth: "user" }, ({ actor, params }) => getOwnListing(actor, params.id!));
export const PUT = route({ auth: "user", body: listingSchema }, ({ actor, params, body }) => updateListing(actor, params.id!, body));
