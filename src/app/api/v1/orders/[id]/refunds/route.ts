import { route } from "@/lib/http";
import { refundSchema } from "@/modules/payments/schemas";
import { refundOrder } from "@/modules/payments/service";

export const POST = route({ auth: "user", body: refundSchema, idempotent: "refund", status: 201 }, ({ actor, params, body }) => refundOrder(actor, params.id!, body));
