import type { PolicyType, Role } from "@/generated/prisma/enums";

export const POLICY_LABELS: Record<PolicyType, string> = {
  TERMS: "Terms of use",
  PRIVACY: "Privacy policy",
  SELLER_AGREEMENT: "Seller agreement",
  REFUND: "Cancellation and refund policy",
  PROHIBITED_ITEMS: "Prohibited items",
  GRIEVANCE: "Grievance redressal",
  COOKIES: "Cookie policy",
};

export const policySlug = (type: PolicyType) => type.toLowerCase().replaceAll("_", "-");
export function policyFromSlug(slug: string): PolicyType | null {
  const key = slug.toUpperCase().replaceAll("-", "_");
  return key in POLICY_LABELS ? (key as PolicyType) : null;
}

/** The seller agreement binds sellers only; everything else applies to every member. */
export const appliesTo = (type: PolicyType, roles: Role[]) => type !== "SELLER_AGREEMENT" || roles.includes("SELLER");

type Published = { id: string; type: PolicyType; requiresConsent: boolean };
export function outstanding<T extends Published>(published: T[], accepted: ReadonlySet<string>, roles: Role[]): T[] {
  return published.filter((p) => p.requiresConsent && appliesTo(p.type, roles) && !accepted.has(p.id));
}
