import { route } from "@/lib/http";
import { getUnreadCounts } from "@/modules/notifications/service";

export const GET = route({ auth: "user" }, ({ actor }) => getUnreadCounts(actor.id));
