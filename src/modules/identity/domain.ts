import type { Role } from "@/generated/prisma/enums";
import { AppError, forbidden } from "@/lib/errors";

export type Actor = {
  id: string;
  name: string;
  email: string;
  image: string | null;
  phone: string | null;
  emailVerified: boolean;
  roles: Role[];
};

const PERMISSIONS = {
  "buyer:portal": ["BUYER"],
  "buyer:purchase": ["BUYER"],
  "seller:portal": ["SELLER"],
  "seller:sell": ["SELLER"],
  "admin:portal": ["MODERATOR", "ADMIN"],
  "admin:moderate": ["MODERATOR", "ADMIN"],
  "admin:cases": ["MODERATOR", "ADMIN"],
  "admin:users": ["ADMIN"],
  "admin:catalogue": ["ADMIN"],
  "admin:orders": ["ADMIN"],
  "admin:payments": ["ADMIN"],
  "admin:policies": ["ADMIN"],
  "admin:settings": ["ADMIN"],
  "admin:audit": ["ADMIN"],
} as const satisfies Record<string, readonly Role[]>;

export type Permission = keyof typeof PERMISSIONS;

export const can = (actor: Pick<Actor, "roles"> | null | undefined, permission: Permission): boolean =>
  Boolean(actor?.roles.some((r) => (PERMISSIONS[permission] as readonly Role[]).includes(r)));

export function assertCan(actor: Actor, permission: Permission): void {
  if (can(actor, permission)) return;
  if (permission.startsWith("seller:")) throw forbidden("Set up your seller profile to do this.");
  if (permission.startsWith("buyer:")) throw forbidden("Turn on buying in your account to do this.");
  throw forbidden();
}

export function assertVerified(actor: Actor): void {
  if (!actor.emailVerified) {
    throw new AppError("EMAIL_UNVERIFIED", "Confirm your email address first. We sent you a link when you signed up.");
  }
}

/** Where to land after signing in, by the roles the person holds. */
export function homeFor(roles: Role[]): string {
  if (roles.includes("ADMIN") || roles.includes("MODERATOR")) return "/admin";
  if (roles.includes("SELLER")) return "/seller";
  return "/buyer";
}

/** Only same-site relative paths survive; anything else falls back. */
export function safeRedirect(target: string | null | undefined, fallback: string): string {
  if (!target || !/^\/(?![/\\])/.test(target) || /[\u0000-\u001f\\]/.test(target)) return fallback;
  return target;
}
