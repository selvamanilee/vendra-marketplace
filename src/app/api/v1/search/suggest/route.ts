import { route } from "@/lib/http";
import { z } from "zod";
import { suggest } from "@/modules/listings/service";

export const GET = route({ auth: "public", query: z.object({ q: z.string().max(120).default("") }) }, ({ query }) => suggest(query.q));
