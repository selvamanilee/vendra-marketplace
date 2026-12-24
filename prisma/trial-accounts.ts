/**
 * Creates sign-ins for a trial site from TRIAL_ACCOUNTS, a JSON list of { id, email, name, roles, passwordHash }.
 * It takes hashes, never passwords. Remove the setting after the deployment that used it.
 */
import { z } from "zod";
import { prisma } from "./seed-client";

const accounts = z.array(z.object({
  id: z.string().min(1), email: z.email().toLowerCase(), name: z.string().min(1),
  roles: z.array(z.enum(["BUYER", "SELLER", "MODERATOR", "ADMIN"])).min(1), passwordHash: z.string().startsWith("scrypt$"),
})).min(1).parse(JSON.parse(process.env.TRIAL_ACCOUNTS || "[]"));

const quiet = { emailMessages: false, emailOrders: false };
for (const { id, ...data } of accounts) {
  const values = { ...data, emailVerifiedAt: new Date() };
  await prisma.user.upsert({
    where: { id },
    create: { id, ...values, notificationSettings: { create: quiet } },
    // A new password ends every session that used the old one.
    update: { ...values, sessionVersion: { increment: 1 } },
  });
  await prisma.notificationSettings.upsert({ where: { userId: id }, create: { userId: id, ...quiet }, update: quiet });
  await prisma.auditLog.create({ data: { action: "trial-account.set", entityType: "User", entityId: id } });
}
console.log(`Trial accounts ready: ${accounts.map((a) => a.email).join(", ")}`);
await prisma.$disconnect();
