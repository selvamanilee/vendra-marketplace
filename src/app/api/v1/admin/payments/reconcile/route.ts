import { route } from "@/lib/http";
import { reconcileNow } from "@/modules/payments/service";

export const POST = route({ auth: "user", rate: { name: "reconcile", limit: 6, windowSec: 600 } }, ({ actor }) => reconcileNow(actor));
