import { route } from "@/lib/http";
import { payoutRequestSchema } from "@/modules/sellers/schemas";
import { requestPayoutAccount } from "@/modules/sellers/service";

export const POST = route({ auth: "user", body: payoutRequestSchema, status: 201 }, ({ actor, body }) => requestPayoutAccount(actor, body));
