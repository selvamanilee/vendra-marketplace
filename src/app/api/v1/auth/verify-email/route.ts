import { route } from "@/lib/http";
import { tokenSchema } from "@/modules/identity/schemas";
import { verifyEmail } from "@/modules/identity/service";

export const POST = route({ auth: "public", body: tokenSchema, skipConsent: true, rate: { name: "verify", limit: 20, windowSec: 900 } }, ({ body }) => verifyEmail(body.token));
