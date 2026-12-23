import { route } from "@/lib/http";
import { changePasswordSchema } from "@/modules/identity/schemas";
import { changePassword } from "@/modules/identity/service";

export const POST = route({ auth: "user", body: changePasswordSchema, rate: { name: "password", limit: 6, windowSec: 900 } }, ({ actor, body }) => changePassword(actor, body));
