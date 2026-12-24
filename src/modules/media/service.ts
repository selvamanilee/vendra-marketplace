import "server-only";
import { randomUUID } from "node:crypto";
import sharp from "sharp";
import { db, isUniqueViolation } from "@/lib/db";
import { conflict, forbidden, invalid, notFound } from "@/lib/errors";
import { logger } from "@/lib/logger";
import { inspectBlob, remove, storageDriver, store } from "@/integrations/storage";
import { assertCan, type Actor } from "@/modules/identity/domain";
import { watermark } from "./watermark";
import { MEDIA_LIMITS, sniff, VIDEO_TYPES, type VideoType } from "./domain";

const select = { id: true, kind: true, url: true, width: true, height: true, contentType: true } as const;

/** `spin` marks a frame of a 360° view, which is stored smaller because the viewer loads all frames. */
export async function uploadMedia(actor: Actor, file: File, spin = false) {
  assertCan(actor, "seller:sell");
  if (file.size > MEDIA_LIMITS.videoBytes) throw invalid("This file is too large. Videos can be up to 50 MB.");
  const data = Buffer.from(await file.arrayBuffer());
  const type = sniff(data);
  if (!type) throw invalid("Use a JPEG, PNG or WebP photo, or an MP4, WebM or MOV video.");

  if (type.startsWith("image/")) {
    if (data.length > MEDIA_LIMITS.imageBytes) throw invalid("Photos can be up to 4 MB.");
    let out;
    try {
      // Re-encoding drops EXIF (including GPS position) and neutralises malformed files.
      out = await sharp(data, { limitInputPixels: 50_000_000, failOn: "error" })
        .rotate().resize({ width: spin ? 900 : 1600, height: spin ? 900 : 1600, fit: "inside", withoutEnlargement: true }).toBuffer({ resolveWithObject: true });
      out = await sharp(out.data).composite([{ input: await watermark(out.info.width, out.info.height) }]).webp({ quality: spin ? 74 : 82 }).toBuffer({ resolveWithObject: true });
    } catch (error) {
      logger.warn("photo not processed", { error });
      throw invalid("This photo could not be read. Try saving it again or use another one.");
    }
    if (out.info.width < 200 || out.info.height < 200) throw invalid("Use a photo at least 200 pixels wide and tall.");
    const stored = await store(`images/${actor.id}/${randomUUID()}.webp`, out.data, "image/webp");
    return db.mediaAsset.create({
      data: { ownerId: actor.id, kind: "IMAGE", url: stored.url, storageKey: stored.key, contentType: "image/webp", sizeBytes: out.data.length, width: out.info.width, height: out.info.height }, select,
    });
  }
  const stored = await store(`videos/${actor.id}/${randomUUID()}.${VIDEO_TYPES[type as VideoType]}`, data, type);
  return db.mediaAsset.create({ data: { ownerId: actor.id, kind: "VIDEO", url: stored.url, storageKey: stored.key, contentType: type, sizeBytes: data.length }, select });
}

/** Rules for a direct browser-to-Blob upload, which bypasses the function body limit. */
export function videoUploadPolicy(actor: Actor, pathname: string) {
  assertCan(actor, "seller:sell");
  if (storageDriver() !== "blob") throw conflict("Direct uploads need Vercel Blob.");
  if (!new RegExp(`^videos/${actor.id}/[a-z0-9-]+\\.(mp4|webm|mov)$`).test(pathname)) throw forbidden("This upload path is not yours.");
  return { allowedContentTypes: Object.keys(VIDEO_TYPES), maximumSizeInBytes: MEDIA_LIMITS.videoBytes, addRandomSuffix: false, allowOverwrite: false, validUntil: Date.now() + 10 * 60_000 };
}

export async function registerVideo(actor: Actor, url: string) {
  assertCan(actor, "seller:sell");
  const blob = await inspectBlob(url).catch(() => { throw invalid("The uploaded video was not found. Try again."); });
  if (!blob.pathname.startsWith(`videos/${actor.id}/`)) throw forbidden("This upload is not yours.");
  const type = sniff(blob.start);
  if (!type?.startsWith("video/") || blob.size > MEDIA_LIMITS.videoBytes) {
    await remove({ url: blob.url, storageKey: blob.pathname });
    throw invalid("Use an MP4, WebM or MOV video up to 50 MB.");
  }
  try {
    return await db.mediaAsset.create({ data: { ownerId: actor.id, kind: "VIDEO", url: blob.url, storageKey: blob.pathname, contentType: type, sizeBytes: blob.size }, select });
  } catch (error) {
    if (isUniqueViolation(error)) throw conflict("This video was already added.");
    throw error;
  }
}

/** Only unattached uploads can be deleted here; attached media changes through the listing. */
export async function deleteUpload(actor: Actor, id: string) {
  const asset = await db.mediaAsset.findFirst({ where: { id, ownerId: actor.id } });
  if (!asset) throw notFound("Upload");
  if (asset.listingId) throw conflict("Remove this photo by editing the listing.");
  await db.mediaAsset.delete({ where: { id } });
  await remove(asset);
  return { deleted: true };
}

/** Removes uploads that were never attached to a listing. */
export async function sweepOrphans(olderThanHours = 24, take = 200) {
  const assets = await db.mediaAsset.findMany({ where: { listingId: null, createdAt: { lt: new Date(Date.now() - olderThanHours * 3600_000) } }, take });
  let removed = 0;
  for (const asset of assets) {
    try {
      await remove(asset);
      await db.mediaAsset.delete({ where: { id: asset.id } });
      removed++;
    } catch (error) {
      logger.warn("orphan media not removed", { assetId: asset.id, error });
    }
  }
  return removed;
}
