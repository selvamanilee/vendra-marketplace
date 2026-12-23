import { route } from "@/lib/http";
import { startPayment } from "@/modules/payments/service";

/** Repeating this call resumes the same attempt; a database index allows one live attempt per order. */
export const POST = route({ auth: "user", rate: { name: "pay", limit: 15, windowSec: 300 } }, ({ actor, params }) => startPayment(actor, params.id!));
