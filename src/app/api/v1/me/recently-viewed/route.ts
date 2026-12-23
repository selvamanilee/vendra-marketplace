import { route } from "@/lib/http";
import { clearRecentlyViewed, getRecentlyViewed } from "@/modules/wishlist/service";

export const GET = route({ auth: "user" }, ({ actor }) => getRecentlyViewed(actor));
export const DELETE = route({ auth: "user" }, ({ actor }) => clearRecentlyViewed(actor));
