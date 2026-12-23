import { route } from "@/lib/http";
import { registerSchema } from "@/modules/identity/schemas";
import { register } from "@/modules/identity/service";

export const POST = route({ auth: "public", body: registerSchema, status: 201, rate: { name: "register", limit: 10, windowSec: 3600 } }, ({ body }) => register(body));
