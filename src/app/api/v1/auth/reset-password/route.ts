import { route } from "@/lib/http";
import { resetPasswordSchema } from "@/modules/identity/schemas";
import { resetPassword } from "@/modules/identity/service";

export const POST = route({ auth: "public", body: resetPasswordSchema, skipConsent: true, rate: { name: "reset", limit: 10, windowSec: 900 } }, ({ body }) => resetPassword(body.token, body.password));
