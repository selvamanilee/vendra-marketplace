import { route } from "@/lib/http";
import { setBlock } from "@/modules/messaging/blocks";

export const PUT = route({ auth: "user" }, ({ actor, params }) => setBlock(actor, params.id!, true));
export const DELETE = route({ auth: "user" }, ({ actor, params }) => setBlock(actor, params.id!, false));
