import { z } from "zod";
import { mediaDetailSchema } from "@/modules/media/domain";
import raw from "./photo-products.json";

/**
 * Sample listings with real photographs. Every photo comes from a source whose licence allows reuse and changes, and
 * names its author and licence. `fetch-sample-photos.ts` turns `src` into the files under public/samples/photos.
 */
const credit = z.object({ author: z.string(), licence: z.string(), licenceUrl: z.url(), source: z.string(), sourceUrl: z.url() });
/** `credit` on a photo replaces the one of its product. */
const photo = mediaDetailSchema.extend({ src: z.url(), page: z.url().optional(), credit: credit.optional(), width: z.number().optional(), height: z.number().optional() });
const schema = z.array(z.object({
  parent: z.string(), category: z.string(), title: z.string(), rupees: z.number().int(),
  attributes: z.record(z.string(), z.union([z.string(), z.number()])),
  credit,
  photos: z.array(photo), spin: z.array(z.url()).default([]),
}));

export const PHOTO_PRODUCTS = schema.parse(raw).map((p) => ({ ...p, id: `sample-photo-${p.title.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "")}` }));
export type PhotoProduct = (typeof PHOTO_PRODUCTS)[number];
export const creditLine = (credit: PhotoProduct["credit"]) => `${credit.author}, ${credit.licence}, from ${credit.source}. Cropped, resized and watermarked.`;
export const photoUrl = (p: PhotoProduct, n: number) => `/samples/photos/${p.id.slice(13)}/${n + 1}.webp`;
export const frameUrl = (p: PhotoProduct, n: number) => `/samples/photos/${p.id.slice(13)}/turn-${String(n + 1).padStart(2, "0")}.webp`;
