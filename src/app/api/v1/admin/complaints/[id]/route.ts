import { route } from "@/lib/http";
import { complaintUpdateSchema } from "@/modules/complaints/schemas";
import { updateComplaint } from "@/modules/complaints/service";

export const POST = route({ auth: "user", body: complaintUpdateSchema }, ({ actor, params, body }) => updateComplaint(actor, params.id!, body));
