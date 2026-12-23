import { route } from "@/lib/http";
import { addressSchema } from "@/modules/addresses/schemas";
import { deleteAddress, saveAddress } from "@/modules/addresses/service";

export const PUT = route({ auth: "user", body: addressSchema }, ({ actor, params, body }) => saveAddress(actor, params.id!, body));
export const DELETE = route({ auth: "user" }, ({ actor, params }) => deleteAddress(actor, params.id!));
