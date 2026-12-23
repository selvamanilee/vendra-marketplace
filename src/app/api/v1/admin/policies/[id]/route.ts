import { route } from "@/lib/http";
import { policyActionSchema, policyUpdateSchema } from "@/modules/policies/schemas";
import { actOnPolicy, updatePolicyDraft } from "@/modules/policies/service";

export const PUT = route({ auth: "user", body: policyUpdateSchema }, ({ actor, params, body }) => updatePolicyDraft(actor, params.id!, body));
export const POST = route({ auth: "user", body: policyActionSchema }, ({ actor, params, body }) => actOnPolicy(actor, params.id!, body.action));
