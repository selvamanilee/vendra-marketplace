import { route } from "@/lib/http";
import { complaintLookupSchema } from "@/modules/complaints/schemas";
import { trackComplaint } from "@/modules/complaints/service";

export const POST = route({ auth: "public", body: complaintLookupSchema, skipConsent: true, rate: { name: "track", limit: 15, windowSec: 900 } }, ({ body }) => trackComplaint(body));
