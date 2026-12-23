import "server-only";
import type { z } from "zod";
import { findCity } from "@/config/locations";
import type { PayoutAccountStatus, PaymentProvider } from "@/generated/prisma/enums";
import { readableCode, slugify } from "@/lib/crypto";
import { db } from "@/lib/db";
import { conflict, invalid, notFound } from "@/lib/errors";
import { enabledProviders } from "@/integrations/payments";
import { audit } from "@/modules/audit/service";
import { assertCan, assertVerified, type Actor } from "@/modules/identity/domain";
import { notify, notifyAdmins } from "@/modules/notifications/service";
import { acceptCurrentPolicies } from "@/modules/policies/service";
import type { onboardSellerSchema, payoutRequestSchema, payoutReviewSchema, sellerProfileSchema } from "./schemas";

const profileData = (input: z.output<typeof sellerProfileSchema>) => ({
  displayName: input.displayName, about: input.about, type: input.type, legalName: input.legalName, gstin: input.gstin, businessAddress: input.businessAddress,
  supportEmail: input.supportEmail, supportPhone: input.supportPhone, city: input.city, state: findCity(input.city)!.state,
});

/** Adds the seller role to an existing identity. Buying and selling share one login. */
export async function onboardSeller(actor: Actor, input: z.output<typeof onboardSellerSchema>) {
  if (actor.roles.includes("SELLER")) throw conflict("You already have a seller profile.");
  await db.$transaction(async (tx) => {
    const data = profileData(input);
    await tx.sellerProfile.create({ data: { ...data, userId: actor.id, slug: `${slugify(input.displayName)}-${readableCode("s", 5).toLowerCase().slice(2)}` } });
    await tx.user.update({ where: { id: actor.id }, data: { roles: { push: "SELLER" } } });
    await acceptCurrentPolicies(actor.id, [...actor.roles, "SELLER"], "seller-onboarding", tx);
    await audit({ actorId: actor.id, action: "seller.onboarded", entityType: "User", entityId: actor.id, metadata: { type: input.type } }, tx);
  });
  return { roles: [...actor.roles, "SELLER"] };
}

export async function updateSellerProfile(actor: Actor, input: z.output<typeof sellerProfileSchema>) {
  assertCan(actor, "seller:portal");
  await db.sellerProfile.update({ where: { userId: actor.id }, data: profileData(input) });
  await audit({ actorId: actor.id, action: "seller.profile_updated", entityType: "User", entityId: actor.id });
  return { saved: true };
}

export async function getOwnSellerProfile(actor: Actor) {
  assertCan(actor, "seller:portal");
  return db.sellerProfile.findUniqueOrThrow({ where: { userId: actor.id }, include: { payoutAccounts: true } });
}

export async function getPublicSeller(slug: string) {
  const seller = await db.sellerProfile.findUnique({ where: { slug }, include: { user: { select: { id: true, status: true, createdAt: true, emailVerifiedAt: true } } } });
  if (!seller || seller.user.status !== "ACTIVE") throw notFound("Seller");
  const completed = await db.order.count({ where: { sellerId: seller.userId, status: "COMPLETED" } });
  return { ...seller, completed };
}

export const averageRating = (s: { ratingCount: number; ratingSum: number }) => (s.ratingCount ? s.ratingSum / s.ratingCount : null);

// ── Online payments ─────────────────────────────────────────────────

/** The account online charges are split to. Prefers the platform's chosen provider. */
export async function getActivePayoutAccount(sellerId: string, preferred: PaymentProvider) {
  const accounts = await db.sellerPayoutAccount.findMany({ where: { sellerId, status: "ACTIVE", provider: { in: enabledProviders() }, providerAccountId: { not: null } } });
  return accounts.find((a) => a.provider === preferred) ?? accounts[0] ?? null;
}

export const hasActivePayoutAccount = async (sellerId: string) => Boolean(await getActivePayoutAccount(sellerId, "RAZORPAY"));

export async function requestPayoutAccount(actor: Actor, input: z.output<typeof payoutRequestSchema>) {
  assertCan(actor, "seller:portal");
  assertVerified(actor);
  if (!enabledProviders().includes(input.provider)) throw invalid("This provider is not available.", { provider: "Choose another provider" });
  const key = { sellerId_provider: { sellerId: actor.id, provider: input.provider } };
  const existing = await db.sellerPayoutAccount.findUnique({ where: key });
  if (existing && existing.status !== "REJECTED") throw conflict("You already asked for this account.");
  const account = await db.sellerPayoutAccount.upsert({
    where: key, create: { sellerId: actor.id, ...input }, update: { status: "REQUESTED", contactEmail: input.contactEmail, note: null },
  });
  await audit({ actorId: actor.id, action: "payout.requested", entityType: "SellerPayoutAccount", entityId: account.id, metadata: { provider: input.provider } });
  await notifyAdmins({ type: "payout", title: "A seller wants to accept online payments", body: `${actor.name} asked for a ${input.provider.toLowerCase()} account.`, href: "/admin/payouts" });
  return { id: account.id, status: account.status };
}

export async function listPayoutAccounts(actor: Actor, status?: PayoutAccountStatus) {
  assertCan(actor, "admin:payments");
  return db.sellerPayoutAccount.findMany({
    where: { ...(status && { status }) }, orderBy: { createdAt: "asc" }, take: 200,
    include: { seller: { select: { displayName: true, legalName: true, type: true, slug: true, userId: true } } },
  });
}

/** An admin links the sub-merchant account after the provider has finished its own KYC. */
export async function reviewPayoutAccount(actor: Actor, id: string, input: z.output<typeof payoutReviewSchema>) {
  assertCan(actor, "admin:payments");
  const account = await db.$transaction(async (tx) => {
    const before = await tx.sellerPayoutAccount.findUnique({ where: { id } });
    if (!before) throw notFound("Payout account");
    const providerAccountId = input.status === "ACTIVE" ? input.providerAccountId : before.providerAccountId;
    const account = await tx.sellerPayoutAccount.update({ where: { id }, data: { status: input.status, note: input.note, providerAccountId, reviewedById: actor.id, reviewedAt: new Date() } });
    await audit({ actorId: actor.id, action: `payout.${input.status.toLowerCase()}`, entityType: "SellerPayoutAccount", entityId: id, metadata: { from: before.providerAccountId, to: providerAccountId, note: input.note } }, tx);
    return account;
  });
  await notify({
    userId: account.sellerId, type: "payout", channel: "orders", href: "/seller/payments",
    title: input.status === "ACTIVE" ? "You can accept online payments" : "Online payments are not active",
    body: input.status === "ACTIVE" ? "Turn on online payment in each listing you want to sell this way." : (input.note ?? "Contact support for details."),
  });
  return { id, status: account.status };
}
