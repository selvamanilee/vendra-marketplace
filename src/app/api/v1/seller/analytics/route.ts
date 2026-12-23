import { route } from "@/lib/http";
import { z } from "zod";
import { getSellerAnalytics } from "@/modules/analytics/service";

export const GET = route({ auth: "user", query: z.object({ days: z.coerce.number().int().min(7).max(90).default(30) }) }, ({ actor, query }) => getSellerAnalytics(actor, query.days));
