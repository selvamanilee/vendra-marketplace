import "server-only";
import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { del, head, put } from "@vercel/blob";
import { env, localDataDir, localDriversAllowed } from "@/config/env";
import { unavailable } from "@/lib/errors";

const ROOT = path.join(localDataDir(), "uploads");
const SAFE_KEY = /^[a-z]+\/[a-z0-9]+\/[a-z0-9-]+\.(webp|mp4|webm|mov)$/;

export const storageDriver = (): "blob" | "local" => {
  if (env().BLOB_READ_WRITE_TOKEN) return "blob";
  if (localDriversAllowed()) return "local";
  throw unavailable("Uploads are not configured yet. Add a Vercel Blob store.");
};

export async function store(key: string, data: Buffer, contentType: string): Promise<{ url: string; key: string }> {
  if (!SAFE_KEY.test(key)) throw new Error("Unsafe storage key");
  if (storageDriver() === "blob") {
    const blob = await put(key, data, { access: "public", contentType, addRandomSuffix: false, token: env().BLOB_READ_WRITE_TOKEN });
    return { url: blob.url, key };
  }
  const file = path.join(ROOT, key);
  await mkdir(path.dirname(file), { recursive: true });
  await writeFile(file, data);
  return { url: `/api/v1/media/files/${key}`, key };
}

export async function remove(asset: { url: string; storageKey: string }): Promise<void> {
  if (storageDriver() === "blob") {
    if (asset.url.startsWith("https://")) await del(asset.url, { token: env().BLOB_READ_WRITE_TOKEN });
  } else if (SAFE_KEY.test(asset.storageKey)) {
    await rm(path.join(ROOT, asset.storageKey), { force: true });
  }
}

/** Serves the local driver only. */
export async function readLocal(key: string): Promise<Buffer | null> {
  if (!localDriversAllowed() || !SAFE_KEY.test(key)) return null;
  return readFile(path.join(ROOT, key)).catch(() => null);
}

/** Confirms that a browser-uploaded blob is in our store, and returns its first bytes. */
export async function inspectBlob(url: string) {
  const meta = await head(url, { token: env().BLOB_READ_WRITE_TOKEN });
  const res = await fetch(meta.url, { headers: { Range: "bytes=0-31" }, signal: AbortSignal.timeout(10_000) });
  if (!res.ok || !res.body) throw unavailable("The upload could not be read back. Try again.");
  // Stop after the first chunk in case the store ignores the range.
  const reader = res.body.getReader();
  const { value } = await reader.read();
  await reader.cancel();
  return { url: meta.url, pathname: meta.pathname, size: meta.size, contentType: meta.contentType, start: Buffer.from(value ?? []).subarray(0, 32) };
}
