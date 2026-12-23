import "server-only";
import type { z } from "zod";
import { appUrl } from "@/config/env";
import { background } from "@/lib/background";
import { hashPassword, randomToken, sha256, verifyPassword } from "@/lib/crypto";
import { db, isUniqueViolation, type Tx } from "@/lib/db";
import { conflict, forbidden, invalid, notFound } from "@/lib/errors";
import { paged, window, type PageInput } from "@/lib/pagination";
import type { AuthTokenType, Role, UserStatus } from "@/generated/prisma/enums";
import type { Prisma } from "@/generated/prisma/client";
import { sendEmail } from "@/integrations/email";
import { audit } from "@/modules/audit/service";
import { acceptCurrentPolicies } from "@/modules/policies/service";
import { assertCan, type Actor } from "./domain";
import type { changePasswordSchema, deleteAccountSchema, registerSchema, updateProfileSchema } from "./schemas";

const TOKEN_TTL: Record<AuthTokenType, number> = { VERIFY_EMAIL: 24 * 3600_000, RESET_PASSWORD: 3600_000 };

async function issueToken(userId: string, type: AuthTokenType, tx: Tx = db): Promise<string> {
  const token = randomToken();
  await tx.authToken.deleteMany({ where: { userId, type } });
  await tx.authToken.create({ data: { userId, type, tokenHash: sha256(token), expiresAt: new Date(Date.now() + TOKEN_TTL[type]) } });
  return token;
}

/** Atomic claim: a token can be used exactly once even under concurrent requests. */
async function redeemToken(token: string, type: AuthTokenType, tx: Tx): Promise<string> {
  const tokenHash = sha256(token);
  const { count } = await tx.authToken.updateMany({ where: { tokenHash, type, usedAt: null, expiresAt: { gt: new Date() } }, data: { usedAt: new Date() } });
  if (!count) throw invalid("This link has expired or was already used. Request a new one.");
  return (await tx.authToken.findUniqueOrThrow({ where: { tokenHash } })).userId;
}

const verificationMail = (to: string, name: string, token: string) =>
  sendEmail({
    to, subject: "Confirm your email address", heading: "Confirm your email address",
    paragraphs: [`Hello ${name},`, "Confirm this address to message sellers, place orders and publish listings. The link works for 24 hours."],
    action: { label: "Confirm email", url: appUrl(`/verify-email?token=${token}`) },
  });

/**
 * Creates an account. An address that is already registered gets an email instead of an
 * error, so the endpoint cannot be used to discover who has an account.
 */
export async function register(input: z.output<typeof registerSchema>) {
  const passwordHash = await hashPassword(input.password);
  const roles: Role[] = ["BUYER"];
  try {
    const { user, token } = await db.$transaction(async (tx) => {
      const user = await tx.user.create({ data: { name: input.name, email: input.email, phone: input.phone ?? null, passwordHash, roles } });
      await acceptCurrentPolicies(user.id, roles, "registration", tx);
      await tx.consentRecord.create({ data: { userId: user.id, kind: "MARKETING_EMAIL", granted: input.marketing, source: "registration" } });
      await audit({ actorId: user.id, action: "user.registered", entityType: "User", entityId: user.id }, tx);
      return { user, token: await issueToken(user.id, "VERIFY_EMAIL", tx) };
    });
    await background("verification email", () => verificationMail(user.email, user.name, token));
  } catch (error) {
    if (!isUniqueViolation(error)) throw error;
    await background("duplicate registration email", () =>
      sendEmail({
        to: input.email, subject: "You already have an account", heading: "You already have an account",
        paragraphs: ["Someone tried to create an account with this address. If it was you, sign in or reset your password. If not, you can ignore this email."],
        action: { label: "Sign in", url: appUrl("/login") },
      }));
  }
  return { email: input.email };
}

export async function resendVerification(actor: Actor) {
  if (actor.emailVerified) return { sent: false };
  const token = await issueToken(actor.id, "VERIFY_EMAIL");
  await background("verification email", () => verificationMail(actor.email, actor.name, token));
  return { sent: true };
}

export async function verifyEmail(token: string) {
  return db.$transaction(async (tx) => {
    const userId = await redeemToken(token, "VERIFY_EMAIL", tx);
    await tx.user.update({ where: { id: userId }, data: { emailVerifiedAt: new Date() } });
    await audit({ actorId: userId, action: "user.email_verified", entityType: "User", entityId: userId }, tx);
    return { verified: true };
  });
}

export async function requestPasswordReset(email: string) {
  // The lookup and send happen after the response, so timing does not reveal accounts either.
  await background("password reset email", async () => {
    const user = await db.user.findUnique({ where: { email } });
    if (!user || user.status !== "ACTIVE") return;
    const token = await issueToken(user.id, "RESET_PASSWORD");
    await sendEmail({
      to: email, subject: "Reset your password", heading: "Reset your password",
      paragraphs: [`Hello ${user.name},`, "Use this link within one hour to choose a new password. If you did not ask for it, ignore this email and your password stays the same."],
      action: { label: "Choose a new password", url: appUrl(`/reset-password?token=${token}`) },
    });
  });
  return { sent: true };
}

export async function resetPassword(token: string, password: string) {
  const passwordHash = await hashPassword(password);
  await db.$transaction(async (tx) => {
    const userId = await redeemToken(token, "RESET_PASSWORD", tx);
    const user = await tx.user.findUniqueOrThrow({ where: { id: userId } });
    await tx.user.update({
      where: { id: userId },
      // Receiving the link proves control of the inbox. Every existing session is revoked.
      data: { passwordHash, emailVerifiedAt: user.emailVerifiedAt ?? new Date(), sessionVersion: { increment: 1 } },
    });
    await audit({ actorId: userId, action: "user.password_reset", entityType: "User", entityId: userId }, tx);
  });
  return { reset: true };
}

export async function verifyCredentials(email: string, password: string) {
  const user = await db.user.findUnique({ where: { email } });
  const ok = await verifyPassword(password, user?.passwordHash);
  if (!user || !ok || user.status === "DELETED") {
    await audit({ actorId: user?.id ?? null, action: "auth.login_failed", entityType: "User", entityId: user?.id ?? null });
    return null;
  }
  if (user.status === "SUSPENDED") return "suspended" as const;
  await db.user.update({ where: { id: user.id }, data: { lastLoginAt: new Date() } });
  await audit({ actorId: user.id, action: "auth.login", entityType: "User", entityId: user.id, metadata: { method: "password" } });
  return user;
}

/** Links or creates the user behind a verified OAuth identity. */
export async function signInWithOAuth(provider: string, profile: { id: string; email: string; name: string; image: string | null }) {
  const email = profile.email.toLowerCase();
  const user = await db.$transaction(async (tx) => {
    const linked = await tx.account.findUnique({
      where: { provider_providerAccountId: { provider, providerAccountId: profile.id } }, include: { user: true },
    });
    if (linked) return linked.user;
    const existing = await tx.user.findUnique({ where: { email } });
    const account = { create: { provider, providerAccountId: profile.id } };
    if (existing?.status === "DELETED") return existing;
    if (existing) {
      return tx.user.update({
        where: { id: existing.id },
        data: {
          accounts: account,
          image: existing.image ?? profile.image,
          // An unverified password may belong to someone who pre-registered this address. Discard it.
          ...(!existing.emailVerifiedAt && { emailVerifiedAt: new Date(), passwordHash: null, sessionVersion: { increment: 1 } }),
        },
      });
    }
    // Consent is collected by the consent gate on the first page load.
    return tx.user.create({ data: { email, name: profile.name, image: profile.image, emailVerifiedAt: new Date(), roles: ["BUYER"], accounts: account } });
  });
  if (user.status !== "ACTIVE") return null;
  await db.user.update({ where: { id: user.id }, data: { lastLoginAt: new Date() } });
  await audit({ actorId: user.id, action: "auth.login", entityType: "User", entityId: user.id, metadata: { method: provider } });
  return user;
}

/** Resolves a session to a live actor. Null when revoked, suspended or deleted. */
export async function loadActor(userId: string, sessionVersion: number): Promise<Actor | null> {
  const u = await db.user.findUnique({
    where: { id: userId },
    select: { id: true, name: true, email: true, image: true, phone: true, emailVerifiedAt: true, roles: true, status: true, sessionVersion: true },
  });
  if (!u || u.status !== "ACTIVE" || u.sessionVersion !== sessionVersion) return null;
  return { id: u.id, name: u.name, email: u.email, image: u.image, phone: u.phone, emailVerified: Boolean(u.emailVerifiedAt), roles: u.roles };
}

// ── Account controls ────────────────────────────────────────────────

export async function updateProfile(actor: Actor, input: z.output<typeof updateProfileSchema>) {
  await db.user.update({ where: { id: actor.id }, data: input });
  return input;
}

export async function hasPassword(userId: string) {
  return Boolean((await db.user.findUniqueOrThrow({ where: { id: userId } })).passwordHash);
}

async function confirmPassword(actor: Actor, password: string, field: string) {
  const user = await db.user.findUniqueOrThrow({ where: { id: actor.id } });
  if (user.passwordHash && !(await verifyPassword(password, user.passwordHash))) {
    throw invalid("Your current password does not match.", { [field]: "This does not match your current password" });
  }
}

export async function changePassword(actor: Actor, input: z.output<typeof changePasswordSchema>) {
  await confirmPassword(actor, input.currentPassword, "currentPassword");
  await db.user.update({ where: { id: actor.id }, data: { passwordHash: await hashPassword(input.newPassword), sessionVersion: { increment: 1 } } });
  await audit({ actorId: actor.id, action: "user.password_changed", entityType: "User", entityId: actor.id });
  return { signedOut: true };
}

export async function revokeSessions(actor: Actor) {
  await db.user.update({ where: { id: actor.id }, data: { sessionVersion: { increment: 1 } } });
  await audit({ actorId: actor.id, action: "user.sessions_revoked", entityType: "User", entityId: actor.id });
  return { signedOut: true };
}

export async function enableBuying(actor: Actor) {
  if (!actor.roles.includes("BUYER")) await db.user.update({ where: { id: actor.id }, data: { roles: { push: "BUYER" } } });
  return { roles: [...new Set<Role>([...actor.roles, "BUYER"])] };
}

/** Everything held about a person, for a data-access request. */
export async function exportAccount(actor: Actor) {
  const userId = actor.id;
  const [user, listings, requests, orders, messages, reviews, wishlist, reports, complaints, consents] = await Promise.all([
    db.user.findUniqueOrThrow({
      where: { id: userId },
      select: { id: true, email: true, name: true, phone: true, roles: true, createdAt: true, lastLoginAt: true, emailVerifiedAt: true, sellerProfile: true, addresses: true, notificationSettings: true },
    }),
    db.listing.findMany({ where: { sellerId: userId }, include: { media: { select: { url: true } } } }),
    db.purchaseRequest.findMany({ where: { buyerId: userId } }),
    db.order.findMany({ where: { OR: [{ buyerId: userId }, { sellerId: userId }] }, omit: { shippingAddress: true }, include: { payments: { select: { status: true, amountMinor: true, provider: true, capturedAt: true } } } }),
    db.message.findMany({ where: { senderId: userId }, select: { body: true, createdAt: true, conversationId: true } }),
    db.review.findMany({ where: { authorId: userId } }),
    db.wishlistItem.findMany({ where: { userId } }),
    db.report.findMany({ where: { reporterId: userId }, omit: { handledById: true } }),
    db.complaint.findMany({ where: { userId }, omit: { handledById: true }, include: { updates: { where: { isInternal: false } } } }),
    db.consentRecord.findMany({ where: { userId } }),
  ]);
  await audit({ actorId: userId, action: "user.data_exported", entityType: "User", entityId: userId });
  return { exportedAt: new Date().toISOString(), user, listings, requests, orders, messages, reviews, wishlist, reports, complaints, consents };
}

/**
 * Erases personal data. Orders, payments and the audit trail are kept, detached from the
 * person's identity, because tax and consumer law require transaction records.
 */
export async function deleteAccount(actor: Actor, input: z.output<typeof deleteAccountSchema>) {
  await confirmPassword(actor, input.password, "password");
  const [open, refunds] = await Promise.all([
    db.order.count({ where: { OR: [{ buyerId: actor.id }, { sellerId: actor.id }], status: { in: ["AWAITING_PAYMENT", "CONFIRMED", "DISPATCHED"] } } }),
    db.refund.count({ where: { order: { OR: [{ buyerId: actor.id }, { sellerId: actor.id }] }, status: { in: ["REQUESTED", "PENDING"] } } }),
  ]);
  if (open || refunds) throw conflict("Finish or cancel your open orders and refunds before deleting your account.");
  if (actor.roles.includes("ADMIN")) await assertAnotherAdmin(actor.id);

  await db.$transaction(async (tx) => {
    const id = actor.id;
    await tx.user.update({
      where: { id },
      data: {
        email: `deleted-${id}@deleted.invalid`, name: "Deleted user", phone: null, image: null, passwordHash: null,
        status: "DELETED", deletedAt: new Date(), roles: [], sessionVersion: { increment: 1 },
      },
    });
    await tx.listing.updateMany({ where: { sellerId: id, status: { not: "SOLD" } }, data: { status: "REMOVED" } });
    await tx.purchaseRequest.updateMany({ where: { OR: [{ buyerId: id }, { sellerId: id }], status: "PENDING" }, data: { status: "WITHDRAWN" } });
    await tx.purchaseRequest.updateMany({ where: { buyerId: id }, data: { shippingAddress: { deleted: true }, note: null } });
    await tx.message.updateMany({ where: { senderId: id }, data: { body: "Message deleted" } });
    await tx.sellerProfile.updateMany({
      where: { userId: id },
      data: { displayName: "Former seller", slug: `former-${id}`, about: null, legalName: null, gstin: null, businessAddress: null, supportEmail: null, supportPhone: null },
    });
    await tx.sellerPayoutAccount.deleteMany({ where: { sellerId: id } });
    for (const remove of [
      tx.account.deleteMany({ where: { userId: id } }), tx.authToken.deleteMany({ where: { userId: id } }),
      tx.address.deleteMany({ where: { userId: id } }), tx.wishlistItem.deleteMany({ where: { userId: id } }),
      tx.recentlyViewed.deleteMany({ where: { userId: id } }), tx.notification.deleteMany({ where: { userId: id } }),
      tx.pushSubscription.deleteMany({ where: { userId: id } }), tx.userBlock.deleteMany({ where: { OR: [{ blockerId: id }, { blockedId: id }] } }),
    ]) await remove;
    await audit({ actorId: id, action: "user.deleted", entityType: "User", entityId: id }, tx);
  });
  return { deleted: true };
}

// ── Administration ──────────────────────────────────────────────────

async function assertAnotherAdmin(userId: string) {
  const others = await db.user.count({ where: { roles: { has: "ADMIN" }, status: "ACTIVE", id: { not: userId } } });
  if (!others) throw conflict("This is the only administrator. Give someone else the role first.");
}

export async function searchUsers(actor: Actor, filter: PageInput & { q?: string; role?: Role; status?: UserStatus }) {
  assertCan(actor, "admin:users");
  const where: Prisma.UserWhereInput = {
    ...(filter.q && { OR: [{ email: { contains: filter.q, mode: "insensitive" } }, { name: { contains: filter.q, mode: "insensitive" } }, { id: filter.q }] }),
    ...(filter.role && { roles: { has: filter.role } }),
    ...(filter.status && { status: filter.status }),
  };
  const [items, total] = await Promise.all([
    db.user.findMany({
      where, orderBy: { createdAt: "desc" }, ...window(filter),
      select: { id: true, name: true, email: true, roles: true, status: true, createdAt: true, lastLoginAt: true, emailVerifiedAt: true, _count: { select: { listings: true, ordersPlaced: true } } },
    }),
    db.user.count({ where }),
  ]);
  return paged(items, total, filter);
}

export async function getUserForAdmin(actor: Actor, id: string) {
  assertCan(actor, "admin:users");
  const user = await db.user.findUnique({
    where: { id },
    omit: { passwordHash: true },
    include: {
      sellerProfile: { include: { payoutAccounts: true } },
      _count: { select: { listings: true, ordersPlaced: true, ordersReceived: true, reviewsReceived: true, complaints: true } },
    },
  });
  if (!user) throw notFound("User");
  const reports = await db.report.count({ where: { target: "USER", targetId: id } });
  return { ...user, reportsAgainst: reports };
}

export async function setUserStatus(actor: Actor, id: string, input: { status: "ACTIVE" | "SUSPENDED"; reason: string | null }) {
  assertCan(actor, "admin:users");
  if (id === actor.id) throw forbidden("You cannot suspend your own account.");
  await db.$transaction(async (tx) => {
    const user = await tx.user.findUnique({ where: { id } });
    if (!user || user.status === "DELETED") throw notFound("User");
    const suspend = input.status === "SUSPENDED";
    await tx.user.update({ where: { id }, data: { status: input.status, suspendedReason: suspend ? input.reason : null, ...(suspend && { sessionVersion: { increment: 1 } }) } });
    // Live listings of a suspended seller must not keep attracting buyers.
    if (suspend) {
      await tx.listing.updateMany({ where: { sellerId: id, status: "ACTIVE" }, data: { status: "PAUSED" } });
      // Never "paused": a paused listing can be resumed without review.
      await tx.listing.updateMany({ where: { sellerId: id, status: "PENDING_REVIEW" }, data: { status: "DRAFT" } });
    }
    await audit({ actorId: actor.id, action: suspend ? "user.suspended" : "user.reinstated", entityType: "User", entityId: id, metadata: { reason: input.reason } }, tx);
  });
  return { status: input.status };
}

export async function setStaffRole(actor: Actor, id: string, input: { role: "MODERATOR" | "ADMIN"; granted: boolean }) {
  assertCan(actor, "admin:users");
  const user = await db.user.findUnique({ where: { id } });
  if (!user || user.status === "DELETED") throw notFound("User");
  if (!input.granted && input.role === "ADMIN") await assertAnotherAdmin(id);
  const roles = input.granted ? [...new Set([...user.roles, input.role])] : user.roles.filter((r) => r !== input.role);
  await db.$transaction(async (tx) => {
    await tx.user.update({ where: { id }, data: { roles } });
    await audit({ actorId: actor.id, action: input.granted ? "user.role_granted" : "user.role_revoked", entityType: "User", entityId: id, metadata: { role: input.role } }, tx);
  });
  return { roles };
}
