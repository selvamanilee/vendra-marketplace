import { route } from "@/lib/http";
import { categorySchema } from "@/modules/categories/schemas";
import { listCategoriesForAdmin, saveCategory } from "@/modules/categories/service";

export const GET = route({ auth: "user" }, ({ actor }) => listCategoriesForAdmin(actor));
export const POST = route({ auth: "user", body: categorySchema, status: 201 }, ({ actor, body }) => saveCategory(actor, null, body));
