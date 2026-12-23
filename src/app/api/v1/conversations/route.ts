import { route } from "@/lib/http";
import { z } from "zod";
import { startConversationSchema } from "@/modules/messaging/schemas";
import { listConversations, startConversation } from "@/modules/messaging/service";

export const GET = route({ auth: "user", query: z.object({ as: z.enum(["buyer", "seller"]).default("buyer") }) }, ({ actor, query }) => listConversations(actor, query.as));
export const POST = route({ auth: "user", body: startConversationSchema, status: 201, rate: { name: "start-chat", limit: 20, windowSec: 3600 } }, ({ actor, body }) => startConversation(actor, body.listingId, body.body));
