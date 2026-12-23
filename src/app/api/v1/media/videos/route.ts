import { route } from "@/lib/http";
import { z } from "zod";
import { registerVideo } from "@/modules/media/service";

export const POST = route({ auth: "user", body: z.object({ url: z.url({ protocol: /^https$/ }) }), status: 201 }, ({ actor, body }) => registerVideo(actor, body.url));
