import { route } from "@/lib/http";
import { pollSchema, sendMessageSchema } from "@/modules/messaging/schemas";
import { readMessages, sendMessage } from "@/modules/messaging/service";

export const GET = route({ auth: "user", query: pollSchema }, ({ actor, params, query }) => readMessages(actor, params.id!, query.after));
export const POST = route({ auth: "user", body: sendMessageSchema, status: 201, rate: { name: "message", limit: 30, windowSec: 60 } }, ({ actor, params, body }) => sendMessage(actor, params.id!, body.body));
