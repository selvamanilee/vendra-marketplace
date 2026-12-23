import { route } from "@/lib/http";
import { syncOwnPayment } from "@/modules/payments/service";

/** Takes no payment details from the browser: the server asks the provider. */
export const POST = route({ auth: "user", skipConsent: true, rate: { name: "sync", limit: 30, windowSec: 300 } }, ({ actor, params }) => syncOwnPayment(actor, params.id!));
