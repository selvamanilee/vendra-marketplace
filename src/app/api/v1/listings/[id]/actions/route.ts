import { route } from "@/lib/http";
import { listingActionSchema } from "@/modules/listings/schemas";
import { actOnListing } from "@/modules/listings/service";

export const POST = route({ auth: "user", body: listingActionSchema }, ({ actor, params, body }) => actOnListing(actor, params.id!, body.action));
