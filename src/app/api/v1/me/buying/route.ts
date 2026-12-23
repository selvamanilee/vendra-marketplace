import { route } from "@/lib/http";
import { enableBuying } from "@/modules/identity/service";

export const POST = route({ auth: "user" }, ({ actor }) => enableBuying(actor));
