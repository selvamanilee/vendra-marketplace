import "server-only";
import { cache } from "react";
import { redirect } from "next/navigation";
import { auth } from "@/auth";
import { AppError } from "@/lib/errors";
import { can, type Actor, type Permission } from "@/modules/identity/domain";
import { loadActor } from "@/modules/identity/service";
import { pendingConsents } from "@/modules/policies/service";

/** The signed-in person, re-read from the database on every request so that revocation is immediate. */
export const getActor = cache(async (): Promise<Actor | null> => {
  const session = await auth();
  const user = session?.user as { id?: string; sv?: number } | undefined;
  return user?.id ? loadActor(user.id, user.sv ?? 0) : null;
});

export async function requireActor(): Promise<Actor> {
  const actor = await getActor();
  if (!actor) throw new AppError("UNAUTHENTICATED", "Sign in to continue.");
  return actor;
}

/** Page guard: signed in, consented, and holding the permission. */
export async function requirePage(path: string, permission?: Permission): Promise<Actor> {
  const actor = await getActor();
  if (!actor) redirect(`/login?next=${encodeURIComponent(path)}`);
  if (permission && !can(actor, permission)) {
    redirect(permission.startsWith("seller:") ? "/register/seller" : permission.startsWith("buyer:") ? "/account?enable=buying" : "/");
  }
  if ((await pendingConsents(actor.id, actor.roles)).length) redirect(`/consent?next=${encodeURIComponent(path)}`);
  return actor;
}

/** Signed in, but not necessarily consented: for leaving the service or changing one's mind. */
export async function requireSignIn(path: string): Promise<Actor> {
  return (await getActor()) ?? redirect(`/login?next=${encodeURIComponent(path)}`);
}
