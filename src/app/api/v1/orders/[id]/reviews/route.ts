import { route } from "@/lib/http";
import { reviewSchema } from "@/modules/reviews/schemas";
import { writeReview } from "@/modules/reviews/service";

export const POST = route({ auth: "user", body: reviewSchema, status: 201 }, ({ actor, params, body }) => writeReview(actor, params.id!, body));
