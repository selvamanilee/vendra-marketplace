import { route } from "@/lib/http";
import { z } from "zod";
import { PurchaseRequestStatus } from "@/generated/prisma/enums";
import { pageSchema } from "@/lib/pagination";
import { purchaseRequestSchema } from "@/modules/requests/schemas";
import { createRequest, listRequests } from "@/modules/requests/service";

export const GET = route({ auth: "user", query: pageSchema.extend({ as: z.enum(["buyer", "seller"]).default("buyer"), status: z.enum(PurchaseRequestStatus).optional() }) }, ({ actor, query }) => listRequests(actor, query.as, query));
export const POST = route({ auth: "user", body: purchaseRequestSchema, idempotent: "purchase-request", status: 201 }, ({ actor, body }) => createRequest(actor, body));
