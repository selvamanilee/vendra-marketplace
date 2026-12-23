import { route } from "@/lib/http";
import { getOrder } from "@/modules/orders/service";

export const GET = route({ auth: "user" }, ({ actor, params }) => getOrder(actor, params.id!));
