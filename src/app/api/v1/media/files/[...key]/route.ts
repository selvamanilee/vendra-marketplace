import { type NextRequest } from "next/server";
import { readLocal } from "@/integrations/storage";

const TYPES: Record<string, string> = { webp: "image/webp", mp4: "video/mp4", webm: "video/webm", mov: "video/quicktime" };

/** Serves uploads from the local development driver. Always 404 on a deployment. */
export async function GET(_: NextRequest, { params }: { params: Promise<{ key: string[] }> }) {
  const key = (await params).key.join("/");
  const data = await readLocal(key);
  if (!data) return new Response("Not found", { status: 404 });
  return new Response(new Uint8Array(data), {
    headers: { "Content-Type": TYPES[key.split(".").pop()!]!, "Cache-Control": "public, max-age=31536000, immutable", "X-Content-Type-Options": "nosniff" },
  });
}
