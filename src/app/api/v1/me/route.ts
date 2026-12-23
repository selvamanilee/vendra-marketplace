import { route } from "@/lib/http";
import { deleteAccountSchema, updateProfileSchema } from "@/modules/identity/schemas";
import { deleteAccount, updateProfile } from "@/modules/identity/service";

export const GET = route({ auth: "user" }, async ({ actor }) => actor);
export const PATCH = route({ auth: "user", body: updateProfileSchema }, ({ actor, body }) => updateProfile(actor, body));
// People can always leave, even if they decline a new policy.
export const DELETE = route({ auth: "user", body: deleteAccountSchema, skipConsent: true, rate: { name: "delete-account", limit: 5, windowSec: 3600 } }, ({ actor, body }) => deleteAccount(actor, body));
