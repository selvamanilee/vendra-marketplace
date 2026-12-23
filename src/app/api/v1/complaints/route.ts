import { route } from "@/lib/http";
import { complaintSchema } from "@/modules/complaints/schemas";
import { fileComplaint } from "@/modules/complaints/service";

export const POST = route({ auth: "public", body: complaintSchema, skipConsent: true, status: 201, rate: { name: "complaint", limit: 5, windowSec: 3600 } }, ({ actor, body }) => fileComplaint(actor, body));
