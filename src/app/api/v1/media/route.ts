import { route } from "@/lib/http";
import { invalid } from "@/lib/errors";
import { MEDIA_LIMITS } from "@/modules/media/domain";
import { uploadMedia } from "@/modules/media/service";

export const POST = route({ auth: "user", status: 201, rate: { name: "upload", limit: 60, windowSec: 600 } }, async ({ actor, req }) => {
  if (Number(req.headers.get("content-length") ?? Infinity) > MEDIA_LIMITS.videoBytes + 64 * 1024) throw invalid("This file is too large.");
  const file = (await req.formData().catch(() => null))?.get("file");
  if (!(file instanceof File)) throw invalid("Attach a file.");
  return uploadMedia(actor, file);
});
