/** Usage: ADMIN_EMAIL=… ADMIN_PASSWORD=… npm run admin:create. Creates the account, or adds the role to an existing one. */
import { hashPassword } from "@/lib/crypto";
import { emailSchema, passwordSchema } from "@/modules/identity/schemas";
import { prisma } from "../prisma/seed-client";

const email = emailSchema.parse(process.env.ADMIN_EMAIL);
const existing = await prisma.user.findUnique({ where: { email } });
if (existing) {
  await prisma.user.update({ where: { email }, data: { roles: [...new Set([...existing.roles, "ADMIN" as const])] } });
  console.log("Added the administrator role to the existing account.");
} else {
  const passwordHash = await hashPassword(passwordSchema.parse(process.env.ADMIN_PASSWORD));
  await prisma.user.create({ data: { email, name: process.env.ADMIN_NAME || "Administrator", passwordHash, emailVerifiedAt: new Date(), roles: ["BUYER", "ADMIN"] } });
  console.log("Administrator created.");
}
await prisma.auditLog.create({ data: { action: "admin.bootstrap", entityType: "User", entityId: (await prisma.user.findUniqueOrThrow({ where: { email } })).id } });
await prisma.$disconnect();
