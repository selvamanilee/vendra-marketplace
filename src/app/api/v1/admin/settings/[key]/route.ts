import { route } from "@/lib/http";
import { z } from "zod";
import { notFound } from "@/lib/errors";
import { settingKeySchema } from "@/modules/settings/schemas";
import { updateSetting } from "@/modules/settings/service";

export const PUT = route({ auth: "user", body: z.record(z.string(), z.unknown()) }, ({ actor, params, body }) => {
  const key = settingKeySchema.safeParse(params.key);
  if (!key.success) throw notFound("Setting");
  return updateSetting(actor, key.data, body);
});
