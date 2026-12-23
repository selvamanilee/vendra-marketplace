import { route } from "@/lib/http";
import { getCategoryTree } from "@/modules/categories/service";

export const GET = route({ auth: "public" }, () => getCategoryTree());
