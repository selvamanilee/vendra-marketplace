import "server-only";
import type { z } from "zod";
import { appUrl } from "@/config/env";
import { background } from "@/lib/background";
import { db } from "@/lib/db";
import { paged, window, type PageInput } from "@/lib/pagination";
import { sendEmail } from "@/integrations/email";
import { sendPush } from "@/integrations/push";
import type { Actor } from "@/modules/identity/domain";
import type { notificationSettingsSchema, pushSubscriptionSchema } from "./schemas";

export type NotifyInput = {
  userId: string;
  type: string;
  title: string;
  body: string;
  href: string;
  channel: "orders" | "messages";
  /** Messages are chatty, so email is opt-in per call. */
  email?: boolean;
};

const DEFAULTS = { emailOrders: true, emailMessages: true, pushOrders: true, pushMessages: true };

/** Stores the notification, then fans out to push and email after the response. Call after commit. */
export async function notify(input: NotifyInput): Promise<void> {
  const { channel, email = true, ...data } = input;
  await db.notification.create({ data });
  await background("notify", async () => {
    const user = await db.user.findUnique({
      where: { id: input.userId },
      select: { email: true, name: true, status: true, emailVerifiedAt: true, notificationSettings: true, pushSubscriptions: true },
    });
    if (!user || user.status !== "ACTIVE") return;
    const prefs = user.notificationSettings ?? DEFAULTS;
    const [wantsEmail, wantsPush] = channel === "orders" ? [prefs.emailOrders, prefs.pushOrders] : [prefs.emailMessages, prefs.pushMessages];
    const jobs: Promise<unknown>[] = [];
    if (email && wantsEmail && user.emailVerifiedAt) {
      jobs.push(sendEmail({ to: user.email, subject: input.title, heading: input.title, paragraphs: [`Hello ${user.name},`, input.body], action: { label: "Open", url: appUrl(input.href) } }));
    }
    if (wantsPush) {
      jobs.push(...user.pushSubscriptions.map(async (s) => {
        const result = await sendPush(s, { title: input.title, body: input.body, href: input.href });
        if (result === "gone") await db.pushSubscription.deleteMany({ where: { id: s.id } });
      }));
    }
    const failed = (await Promise.allSettled(jobs)).find((r) => r.status === "rejected");
    if (failed) throw failed.reason;
  });
}

/** Alerts everyone who can act on an operational problem. */
export async function notifyAdmins(input: Omit<NotifyInput, "userId" | "channel">) {
  const admins = await db.user.findMany({ where: { roles: { has: "ADMIN" }, status: "ACTIVE" }, select: { id: true } });
  await Promise.all(admins.map((a) => notify({ ...input, userId: a.id, channel: "orders" })));
}

export async function listNotifications(actor: Actor, page: PageInput) {
  const where = { userId: actor.id };
  const [items, total] = await Promise.all([
    db.notification.findMany({ where, orderBy: { createdAt: "desc" }, ...window(page) }),
    db.notification.count({ where }),
  ]);
  return paged(items, total, page);
}

export async function getUnreadCounts(userId: string) {
  const [notifications, rows] = await Promise.all([
    db.notification.count({ where: { userId, readAt: null } }),
    db.$queryRaw<{ n: number }[]>`
      SELECT count(*)::int AS n FROM "Conversation" c
      WHERE (c."buyerId" = ${userId} OR c."sellerId" = ${userId})
        AND EXISTS (
          SELECT 1 FROM "Message" m WHERE m."conversationId" = c."id" AND m."senderId" <> ${userId}
            AND m."createdAt" > coalesce(CASE WHEN c."buyerId" = ${userId} THEN c."buyerReadAt" ELSE c."sellerReadAt" END, 'epoch'))`,
  ]);
  return { notifications, messages: rows[0]?.n ?? 0 };
}

export async function markRead(actor: Actor, ids?: string[]) {
  const { count } = await db.notification.updateMany({
    where: { userId: actor.id, readAt: null, ...(ids && { id: { in: ids } }) },
    data: { readAt: new Date() },
  });
  return { count };
}

export async function getNotificationSettings(userId: string) {
  const row = await db.notificationSettings.findUnique({ where: { userId } });
  return row ? { emailOrders: row.emailOrders, emailMessages: row.emailMessages, pushOrders: row.pushOrders, pushMessages: row.pushMessages } : DEFAULTS;
}

export async function saveNotificationSettings(actor: Actor, input: z.output<typeof notificationSettingsSchema>) {
  await db.notificationSettings.upsert({ where: { userId: actor.id }, create: { userId: actor.id, ...input }, update: input });
  return input;
}

export async function savePushSubscription(actor: Actor, input: z.output<typeof pushSubscriptionSchema>) {
  const data = { userId: actor.id, p256dh: input.keys.p256dh, auth: input.keys.auth };
  await db.pushSubscription.upsert({ where: { endpoint: input.endpoint }, create: { endpoint: input.endpoint, ...data }, update: data });
  return { subscribed: true };
}

export async function removePushSubscription(actor: Actor, endpoint: string) {
  await db.pushSubscription.deleteMany({ where: { endpoint, userId: actor.id } });
  return { subscribed: false };
}
