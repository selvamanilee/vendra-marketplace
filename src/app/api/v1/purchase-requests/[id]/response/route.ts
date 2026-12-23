import { route } from "@/lib/http";
import { respondSchema } from "@/modules/requests/schemas";
import { respondToRequest } from "@/modules/requests/service";

export const POST = route({ auth: "user", body: respondSchema }, ({ actor, params, body }) => respondToRequest(actor, params.id!, body));
