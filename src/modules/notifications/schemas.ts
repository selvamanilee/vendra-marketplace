import { z } from "zod";

export const notificationSettingsSchema = z.object({
  emailOrders: z.boolean(), emailMessages: z.boolean(), pushOrders: z.boolean(), pushMessages: z.boolean(),
});
export const pushSubscriptionSchema = z.object({
  endpoint: z.url({ protocol: /^https$/ }).max(1000),
  keys: z.object({ p256dh: z.string().max(200), auth: z.string().max(100) }),
});
export const markReadSchema = z.object({ ids: z.array(z.string()).max(100).optional() });
