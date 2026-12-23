import { route } from "@/lib/http";
import { z } from "zod";
import { setReviewHidden } from "@/modules/reviews/service";

export const POST = route({ auth: "user", body: z.object({ hidden: z.boolean() }) }, ({ actor, params, body }) => setReviewHidden(actor, params.id!, body.hidden));
