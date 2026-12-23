import { route } from "@/lib/http";
import { notificationSettingsSchema } from "@/modules/notifications/schemas";
import { getNotificationSettings, saveNotificationSettings } from "@/modules/notifications/service";

export const GET = route({ auth: "user" }, ({ actor }) => getNotificationSettings(actor.id));
export const PUT = route({ auth: "user", body: notificationSettingsSchema }, ({ actor, body }) => saveNotificationSettings(actor, body));
