import { route } from "@/lib/http";
import { deleteUpload } from "@/modules/media/service";

export const DELETE = route({ auth: "user" }, ({ actor, params }) => deleteUpload(actor, params.id!));
