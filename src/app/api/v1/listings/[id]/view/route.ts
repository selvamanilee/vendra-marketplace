import { route } from "@/lib/http";
import { clientIp } from "@/lib/request-context";
import { recordView } from "@/modules/listings/service";

export const POST = route({ auth: "public", skipConsent: true }, ({ actor, params, req }) => recordView(params.id!, actor, clientIp(req.headers)));
