import { route } from "@/lib/http";
import { z } from "zod";
import { ListingStatus } from "@/generated/prisma/enums";
import { pageSchema } from "@/lib/pagination";
import { listOwnListings } from "@/modules/listings/service";

export const GET = route({ auth: "user", query: pageSchema.extend({ status: z.enum(ListingStatus).optional() }) }, ({ actor, query }) => listOwnListings(actor, query));
