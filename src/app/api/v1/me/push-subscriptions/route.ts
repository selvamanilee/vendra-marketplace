import { route } from "@/lib/http";
import { z } from "zod";
import { pushSubscriptionSchema } from "@/modules/notifications/schemas";
import { removePushSubscription, savePushSubscription } from "@/modules/notifications/service";

export const POST = route({ auth: "user", body: pushSubscriptionSchema, status: 201 }, ({ actor, body }) => savePushSubscription(actor, body));
export const DELETE = route({ auth: "user", body: z.object({ endpoint: z.string().max(1000) }) }, ({ actor, body }) => removePushSubscription(actor, body.endpoint));
