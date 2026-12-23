import { route } from "@/lib/http";
import { moderationSchema } from "@/modules/listings/schemas";
import { moderateListing } from "@/modules/listings/service";

export const POST = route({ auth: "user", body: moderationSchema }, ({ actor, params, body }) => moderateListing(actor, params.id!, body));
