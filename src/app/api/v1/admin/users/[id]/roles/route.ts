import { route } from "@/lib/http";
import { z } from "zod";
import { setStaffRole } from "@/modules/identity/service";

export const POST = route({ auth: "user", body: z.object({ role: z.enum(["MODERATOR", "ADMIN"]), granted: z.boolean() }) }, ({ actor, params, body }) => setStaffRole(actor, params.id!, body));
