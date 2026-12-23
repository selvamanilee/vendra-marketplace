import { route } from "@/lib/http";
import { handleUpload, type HandleUploadBody } from "@vercel/blob/client";
import { NextResponse } from "next/server";
import { z } from "zod";
import { videoUploadPolicy } from "@/modules/media/service";

/** Issues a short-lived token for a direct browser-to-Blob upload. The reply shape is fixed by the Blob SDK. */
export const POST = route({ auth: "user", body: z.looseObject({ type: z.literal("blob.generate-client-token") }), rate: { name: "upload", limit: 60, windowSec: 600 } }, async ({ actor, body, req }) =>
  NextResponse.json(await handleUpload({ body: body as unknown as HandleUploadBody, request: req, onBeforeGenerateToken: async (pathname) => videoUploadPolicy(actor, pathname) })));
