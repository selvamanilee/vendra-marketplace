import { route } from "@/lib/http";
import { createListingSchema, searchSchema } from "@/modules/listings/schemas";
import { createListing, searchListings } from "@/modules/listings/service";

export const GET = route({ auth: "public", query: searchSchema }, ({ query }) => searchListings(query));
export const POST = route({ auth: "user", body: createListingSchema, status: 201, rate: { name: "create-listing", limit: 30, windowSec: 3600 } }, ({ actor, body }) => createListing(actor, body));
