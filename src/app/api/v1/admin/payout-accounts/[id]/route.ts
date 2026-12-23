import { route } from "@/lib/http";
import { payoutReviewSchema } from "@/modules/sellers/schemas";
import { reviewPayoutAccount } from "@/modules/sellers/service";

export const POST = route({ auth: "user", body: payoutReviewSchema }, ({ actor, params, body }) => reviewPayoutAccount(actor, params.id!, body));
