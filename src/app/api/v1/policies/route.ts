import { route } from "@/lib/http";
import { getPublishedPolicies } from "@/modules/policies/service";

export const GET = route({ auth: "public" }, () => getPublishedPolicies());
