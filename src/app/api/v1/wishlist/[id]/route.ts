import { route } from "@/lib/http";
import { removeFromWishlist, saveToWishlist } from "@/modules/wishlist/service";

export const PUT = route({ auth: "user" }, ({ actor, params }) => saveToWishlist(actor, params.id!));
export const DELETE = route({ auth: "user" }, ({ actor, params }) => removeFromWishlist(actor, params.id!));
