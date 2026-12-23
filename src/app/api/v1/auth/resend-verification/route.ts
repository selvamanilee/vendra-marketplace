import { route } from "@/lib/http";
import { resendVerification } from "@/modules/identity/service";

export const POST = route({ auth: "user", skipConsent: true, rate: { name: "resend", limit: 4, windowSec: 3600 } }, ({ actor }) => resendVerification(actor));
