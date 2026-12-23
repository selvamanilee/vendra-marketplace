import { route } from "@/lib/http";
import { onboardSellerSchema, sellerProfileSchema } from "@/modules/sellers/schemas";
import { getOwnSellerProfile, onboardSeller, updateSellerProfile } from "@/modules/sellers/service";

export const GET = route({ auth: "user" }, ({ actor }) => getOwnSellerProfile(actor));
export const POST = route({ auth: "user", body: onboardSellerSchema, status: 201 }, ({ actor, body }) => onboardSeller(actor, body));
export const PUT = route({ auth: "user", body: sellerProfileSchema }, ({ actor, body }) => updateSellerProfile(actor, body));
