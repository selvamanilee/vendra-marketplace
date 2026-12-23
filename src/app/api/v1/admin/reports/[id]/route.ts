import { route } from "@/lib/http";
import { resolveReportSchema } from "@/modules/reports/schemas";
import { resolveReport } from "@/modules/reports/service";

export const POST = route({ auth: "user", body: resolveReportSchema }, ({ actor, params, body }) => resolveReport(actor, params.id!, body));
