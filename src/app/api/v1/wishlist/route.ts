import { route } from "@/lib/http";
import { pageSchema } from "@/lib/pagination";
import { getWishlist } from "@/modules/wishlist/service";

export const GET = route({ auth: "user", query: pageSchema }, ({ actor, query }) => getWishlist(actor, query));
