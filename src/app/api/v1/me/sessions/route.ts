import { route } from "@/lib/http";
import { revokeSessions } from "@/modules/identity/service";

export const DELETE = route({ auth: "user", skipConsent: true }, ({ actor }) => revokeSessions(actor));
