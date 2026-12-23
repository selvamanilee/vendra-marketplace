import { route } from "@/lib/http";
import { categorySchema } from "@/modules/categories/schemas";
import { deleteCategory, saveCategory } from "@/modules/categories/service";

export const PUT = route({ auth: "user", body: categorySchema }, ({ actor, params, body }) => saveCategory(actor, params.id!, body));
export const DELETE = route({ auth: "user" }, ({ actor, params }) => deleteCategory(actor, params.id!));
