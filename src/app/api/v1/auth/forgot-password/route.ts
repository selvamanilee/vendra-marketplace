import { route } from "@/lib/http";
import { consume } from "@/lib/rate-limit";
import { emailOnlySchema } from "@/modules/identity/schemas";
import { requestPasswordReset } from "@/modules/identity/service";

export const POST = route({ auth: "public", body: emailOnlySchema, skipConsent: true, rate: { name: "forgot", limit: 10, windowSec: 3600 } }, async ({ body }) => {
  await consume({ name: "forgot-email", limit: 4, windowSec: 3600 }, body.email);
  return requestPasswordReset(body.email);
});
