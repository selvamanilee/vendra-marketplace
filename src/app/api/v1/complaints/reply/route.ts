import { route } from "@/lib/http";
import { complaintReplySchema } from "@/modules/complaints/schemas";
import { replyToComplaint } from "@/modules/complaints/service";

export const POST = route({ auth: "public", body: complaintReplySchema, skipConsent: true, status: 201, rate: { name: "complaint-reply", limit: 10, windowSec: 3600 } }, ({ body }) => replyToComplaint(body));
