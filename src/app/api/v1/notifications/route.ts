import { route } from "@/lib/http";
import { pageSchema } from "@/lib/pagination";
import { markReadSchema } from "@/modules/notifications/schemas";
import { listNotifications, markRead } from "@/modules/notifications/service";

export const GET = route({ auth: "user", query: pageSchema }, ({ actor, query }) => listNotifications(actor, query));
export const PATCH = route({ auth: "user", body: markReadSchema, skipConsent: true }, ({ actor, body }) => markRead(actor, body.ids));
