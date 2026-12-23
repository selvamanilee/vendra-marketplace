import { route } from "@/lib/http";
import { consentSchema } from "@/modules/policies/schemas";
import { getConsentState, recordConsent } from "@/modules/policies/service";

export const GET = route({ auth: "user" }, ({ actor }) => getConsentState(actor.id));
export const POST = route({ auth: "user", body: consentSchema, skipConsent: true, status: 201 }, ({ actor, body }) => recordConsent(actor, body));
