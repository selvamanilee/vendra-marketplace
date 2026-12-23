import { route } from "@/lib/http";
import { resolveMismatch } from "@/modules/payments/service";

export const POST = route({ auth: "user" }, ({ actor, params }) => resolveMismatch(actor, params.id!));
