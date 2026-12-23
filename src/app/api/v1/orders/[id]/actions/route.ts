import { route } from "@/lib/http";
import { orderActionSchema } from "@/modules/orders/schemas";
import { actOnOrder } from "@/modules/orders/service";

export const POST = route({ auth: "user", body: orderActionSchema }, ({ actor, params, body }) => actOnOrder(actor, params.id!, body.action, body.note));
