import { route } from "@/lib/http";
import { z } from "zod";
import { optionalText } from "@/modules/identity/schemas";
import { setUserStatus } from "@/modules/identity/service";

const body = z.object({ status: z.enum(["ACTIVE", "SUSPENDED"]), reason: optionalText(300) })
  .refine((b) => b.status === "ACTIVE" || (b.reason?.length ?? 0) >= 5, { message: "Give a reason of at least 5 characters", path: ["reason"] });
export const POST = route({ auth: "user", body }, ({ actor, params, body }) => setUserStatus(actor, params.id!, body));
