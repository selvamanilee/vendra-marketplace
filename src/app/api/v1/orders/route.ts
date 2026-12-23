import { route } from "@/lib/http";
import { z } from "zod";
import { OrderStatus } from "@/generated/prisma/enums";
import { pageSchema } from "@/lib/pagination";
import { buyNowSchema } from "@/modules/orders/schemas";
import { buyNow, listOrders } from "@/modules/orders/service";

export const GET = route({ auth: "user", query: pageSchema.extend({ as: z.enum(["buyer", "seller"]).default("buyer"), status: z.enum(OrderStatus).optional() }) }, ({ actor, query }) => listOrders(actor, query.as, query));
export const POST = route({ auth: "user", body: buyNowSchema, idempotent: "buy-now", status: 201 }, ({ actor, body }) => buyNow(actor, body));
