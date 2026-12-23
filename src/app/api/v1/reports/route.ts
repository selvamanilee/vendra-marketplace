import { route } from "@/lib/http";
import { reportSchema } from "@/modules/reports/schemas";
import { fileReport, listOwnReports } from "@/modules/reports/service";

export const GET = route({ auth: "user" }, ({ actor }) => listOwnReports(actor));
export const POST = route({ auth: "user", body: reportSchema, status: 201, rate: { name: "report", limit: 20, windowSec: 3600 } }, ({ actor, body }) => fileReport(actor, body));
