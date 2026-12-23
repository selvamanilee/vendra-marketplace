import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { readdir, readFile, rm } from "node:fs/promises";
import { db } from "@/lib/db";
import { fileComplaint, replyToComplaint, trackComplaint, updateComplaint } from "@/modules/complaints/service";
import type { Actor } from "@/modules/identity/domain";
import { registerSchema } from "@/modules/identity/schemas";
import { deleteAccount, exportAccount, loadActor, register, requestPasswordReset, resetPassword, setStaffRole, setUserStatus, signInWithOAuth, verifyCredentials, verifyEmail } from "@/modules/identity/service";
import { actOnPolicy, createPolicyDraft, pendingConsents, recordConsent, updatePolicyDraft } from "@/modules/policies/service";
import { fileReport, resolveReport } from "@/modules/reports/service";
import { onboardSeller } from "@/modules/sellers/service";
import { getSetting, updateSetting } from "@/modules/settings/service";
import { makeListing, makeUser, resetDatabase } from "../support/world";

const dir = process.env.LOCAL_DATA_DIR!;
let buyer: Actor, admin: Actor;
beforeEach(async () => {
  await resetDatabase();
  await rm(`${dir}/mail`, { recursive: true, force: true });
  [buyer, admin] = [await makeUser("Asha Buyer", ["BUYER"]), await makeUser("Ann Admin", ["ADMIN"])];
});
afterAll(() => db.$disconnect());

const mails = async () => Promise.all((await readdir(`${dir}/mail`).catch(() => [])).sort().map(async (f) => JSON.parse(await readFile(`${dir}/mail/${f}`, "utf8"))));
const tokenIn = (mail: { action: { url: string } }) => new URL(mail.action.url).searchParams.get("token")!;
const signup = (email = "new@example.com") => register(registerSchema.parse({ name: "New Person", email, password: "correct horse battery", acceptPolicies: true }));

describe("accounts", () => {
  it("registers with consent, verifies once, and signs in", async () => {
    await signup("New@Example.com");
    const user = await db.user.findUniqueOrThrow({ where: { email: "new@example.com" } });
    expect(user.passwordHash).toMatch(/^scrypt\$/);
    expect(await pendingConsents(user.id, user.roles)).toEqual([]);
    const token = tokenIn((await mails())[0]);
    expect(JSON.stringify(await db.authToken.findMany())).not.toContain(token);
    await verifyEmail(token);
    await expect(verifyEmail(token)).rejects.toMatchObject({ code: "VALIDATION" });
    expect(await verifyCredentials("new@example.com", "correct horse battery")).toMatchObject({ id: user.id });
    expect(await verifyCredentials("new@example.com", "wrong password")).toBeNull();
    expect(await verifyCredentials("nobody@example.com", "whatever it is")).toBeNull();
  });

  it("does not reveal that an address is registered", async () => {
    const first = await signup();
    expect(await signup()).toEqual(first);
    expect((await mails()).map((m) => m.subject)).toEqual(["Confirm your email address", "You already have an account"]);
    expect(await requestPasswordReset("nobody@example.com")).toEqual(await requestPasswordReset("new@example.com"));
  });

  it("revokes sessions after a password reset", async () => {
    await signup();
    const user = await db.user.findUniqueOrThrow({ where: { email: "new@example.com" } });
    await requestPasswordReset(user.email);
    await resetPassword(tokenIn((await mails()).at(-1)), "a brand new passphrase");
    expect(await loadActor(user.id, user.sessionVersion)).toBeNull();
    expect(await verifyCredentials(user.email, "a brand new passphrase")).toBeTruthy();
  });

  it("discards a password set by someone who pre-registered another person's address", async () => {
    await signup("victim@example.com");
    const u = await signInWithOAuth("google", { id: "g1", email: "victim@example.com", name: "Victim", image: null });
    expect(u).toMatchObject({ passwordHash: null, sessionVersion: 1 });
    expect(await verifyCredentials("victim@example.com", "correct horse battery")).toBeNull();
    expect((await signInWithOAuth("google", { id: "g1", email: "victim@example.com", name: "Victim", image: null }))!.id).toBe(u!.id);
  });

  it("suspends immediately and protects the last administrator", async () => {
    await setUserStatus(admin, buyer.id, { status: "SUSPENDED", reason: "Fraud reports" });
    expect(await loadActor(buyer.id, 0)).toBeNull();
    await expect(setStaffRole(admin, admin.id, { role: "ADMIN", granted: false })).rejects.toMatchObject({ code: "CONFLICT" });
    await expect(setUserStatus(buyer, admin.id, { status: "SUSPENDED", reason: "x" })).rejects.toMatchObject({ code: "FORBIDDEN" });
  });

  it("adds the seller role with its own consent", async () => {
    const profile = { displayName: "Asha's attic", about: null, type: "INDIVIDUAL", legalName: null, gstin: null, businessAddress: null, supportEmail: null, supportPhone: null, city: "Pune", acceptAgreement: true } as const;
    await onboardSeller(buyer, profile);
    expect((await loadActor(buyer.id, 0))!.roles).toEqual(["BUYER", "SELLER"]);
    expect(await db.consentRecord.count({ where: { userId: buyer.id, policy: { type: "SELLER_AGREEMENT" } } })).toBe(1);
  });

  it("exports and erases personal data but keeps transaction records", async () => {
    const seller = await makeUser("Ravi", ["SELLER"]);
    const l = await makeListing(seller.id);
    const o = await db.order.create({ data: { number: "VN-1", listingId: l.id, buyerId: buyer.id, sellerId: seller.id, itemTitle: "x", unitPriceMinor: 100, quantity: 1, totalMinor: 100, paymentMethod: "DIRECT", fulfilment: "MEETUP", status: "CONFIRMED" } });
    expect((await exportAccount(buyer)).orders).toHaveLength(1);
    await expect(deleteAccount(buyer, { confirm: "DELETE", password: "" })).rejects.toMatchObject({ code: "CONFLICT" });
    await db.order.update({ where: { id: o.id }, data: { status: "COMPLETED" } });
    await deleteAccount(buyer, { confirm: "DELETE", password: "" });
    expect(await db.user.findUniqueOrThrow({ where: { id: buyer.id } })).toMatchObject({ name: "Deleted user", phone: null, status: "DELETED", roles: [] });
    expect(await db.order.count()).toBe(1);
    expect(JSON.stringify(await db.user.findMany())).not.toContain(buyer.email);
  });
});

describe("policies", () => {
  const body = "This is the new text of the policy, long enough to be accepted.";
  it("asks everyone again when a new version is published, and freezes published text", async () => {
    await recordConsent(buyer, { kind: "POLICY", policyIds: (await pendingConsents(buyer.id, buyer.roles)).map((p) => p.id) });
    expect(await pendingConsents(buyer.id, buyer.roles)).toEqual([]);
    const v2 = await createPolicyDraft(admin, { type: "TERMS", title: "Terms of use", body, changeNote: null, requiresConsent: true });
    expect(v2.version).toBe(2);
    await actOnPolicy(admin, v2.id, "publish");
    expect(await pendingConsents(buyer.id, buyer.roles)).toMatchObject([{ id: v2.id }]);
    await expect(updatePolicyDraft(admin, v2.id, { title: "Changed", body, changeNote: null, requiresConsent: true })).rejects.toMatchObject({ code: "CONFLICT" });
    await expect(createPolicyDraft(buyer, { type: "TERMS", title: "x", body, changeNote: null, requiresConsent: false })).rejects.toMatchObject({ code: "FORBIDDEN" });
  });
  it("keeps consent and audit history unchangeable in the database", async () => {
    await updateSetting(admin, "commerce", { platformFeeBps: 200 });
    expect((await getSetting("commerce")).platformFeeBps).toBe(200);
    await expect(db.auditLog.updateMany({ data: { action: "x" } })).rejects.toThrow(/append-only/);
    await expect(db.auditLog.deleteMany()).rejects.toThrow(/append-only/);
    await recordConsent(buyer, { kind: "MARKETING_EMAIL", granted: true });
    await expect(db.consentRecord.updateMany({ data: { granted: false } })).rejects.toThrow(/append-only/);
  });
});

describe("complaints and reports", () => {
  it("tracks a complaint from a person without an account", async () => {
    const { ticket } = await fileComplaint(null, { name: "Meera", email: "meera@example.com", category: "ORDER", subject: "Item never came", description: "I paid the seller and nothing arrived.", orderNumber: null });
    await expect(trackComplaint({ ticket, email: "other@example.com" })).rejects.toMatchObject({ code: "NOT_FOUND" });
    const c = await db.complaint.findUniqueOrThrow({ where: { ticket } });
    await updateComplaint(admin, c.id, { body: "Seller has three similar cases", isInternal: true });
    expect((await db.complaint.findUniqueOrThrow({ where: { ticket } })).acknowledgedAt).toBeNull();
    await updateComplaint(admin, c.id, { body: "We are looking into it.", isInternal: false });
    const seen = await replyToComplaint({ ticket, email: "meera@example.com", body: "Thank you" });
    expect(seen.updates.map((u) => [u.body, u.fromTeam])).toEqual([["We are looking into it.", true], ["Thank you", false]]);
    await updateComplaint(admin, c.id, { body: "Refund arranged with the seller.", isInternal: false, status: "RESOLVED" });
    expect(await trackComplaint({ ticket, email: "meera@example.com" })).toMatchObject({ status: "RESOLVED", resolution: "Refund arranged with the seller." });
  });
  it("accepts one report per person and target, and closes it with a reason", async () => {
    const seller = await makeUser("Ravi", ["SELLER"]);
    const l = await makeListing(seller.id);
    const input = { target: "LISTING", targetId: l.id, reason: "COUNTERFEIT", details: null } as const;
    const { id } = await fileReport(buyer, input);
    await expect(fileReport(buyer, input)).rejects.toMatchObject({ code: "CONFLICT" });
    await expect(fileReport(buyer, { ...input, targetId: "missing" })).rejects.toMatchObject({ code: "NOT_FOUND" });
    await expect(resolveReport(buyer, id, { status: "RESOLVED", resolution: "x" })).rejects.toMatchObject({ code: "FORBIDDEN" });
    await resolveReport(admin, id, { status: "RESOLVED", resolution: "Listing removed" });
    expect(await db.notification.count({ where: { userId: buyer.id, type: "report" } })).toBe(1);
  });
});
