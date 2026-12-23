import { route } from "@/lib/http";
import { policyDraftSchema } from "@/modules/policies/schemas";
import { createPolicyDraft } from "@/modules/policies/service";

export const POST = route({ auth: "user", body: policyDraftSchema, status: 201 }, ({ actor, body }) => createPolicyDraft(actor, body));
