import { route } from "@/lib/http";
import { addressSchema } from "@/modules/addresses/schemas";
import { listAddresses, saveAddress } from "@/modules/addresses/service";

export const GET = route({ auth: "user" }, ({ actor }) => listAddresses(actor));
export const POST = route({ auth: "user", body: addressSchema, status: 201 }, ({ actor, body }) => saveAddress(actor, null, body));
