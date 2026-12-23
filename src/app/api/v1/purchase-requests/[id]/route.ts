import { route } from "@/lib/http";
import { withdrawRequest } from "@/modules/requests/service";

export const DELETE = route({ auth: "user" }, ({ actor, params }) => withdrawRequest(actor, params.id!));
