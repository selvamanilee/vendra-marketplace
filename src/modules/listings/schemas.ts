import { z } from "zod";
import { findCity } from "@/config/locations";
import { ItemCondition } from "@/generated/prisma/enums";
import { MAX_PRICE_MINOR, MIN_PRICE_MINOR, toMinor } from "@/lib/money";
import { mediaDetailSchema, MEDIA_LIMITS } from "@/modules/media/domain";

export const priceSchema = z.coerce.number("Enter a price in rupees")
  .min(MIN_PRICE_MINOR / 100, "The lowest price is ₹1").max(MAX_PRICE_MINOR / 100, "The highest price is ₹2 crore")
  .refine((n) => Math.abs(n * 100 - Math.round(n * 100)) < 1e-6, "Use at most two decimal places").transform(toMinor);

export const listingSchema = z.object({
  title: z.string().trim().min(8, "Use at least 8 characters so buyers know what it is").max(100),
  description: z.string().trim().min(20, "Describe the item in at least 20 characters").max(5000),
  categoryId: z.string().min(1, "Choose a category"),
  price: priceSchema,
  negotiable: z.boolean().default(true),
  condition: z.enum(ItemCondition, "Choose the condition"),
  quantity: z.coerce.number().int().min(1, "Enter at least 1").max(999).default(1),
  city: z.string().refine((c) => Boolean(findCity(c)), "Choose a city from the list"),
  locality: z.string().trim().max(80).nullish().transform((v) => v || null),
  attributes: z.record(z.string(), z.unknown()).default({}),
  allowDirect: z.boolean().default(true),
  allowOnline: z.boolean().default(false),
  mediaIds: z.array(z.string()).max(MEDIA_LIMITS.imagesPerListing + MEDIA_LIMITS.spinFrames + MEDIA_LIMITS.videosPerListing).default([]),
  /** What each photo shows and where its damage is, by media id. */
  mediaDetails: z.record(z.string(), mediaDetailSchema).default({}),
}).refine((l) => l.allowDirect || l.allowOnline, { message: "Choose at least one way to be paid", path: ["allowDirect"] });

export const createListingSchema = z.intersection(listingSchema, z.object({ submit: z.boolean().default(false) }));
export const listingActionSchema = z.object({ action: z.enum(["submit", "pause", "resume", "mark-sold", "remove", "renew"]) });
export const moderationSchema = z.object({
  decision: z.enum(["APPROVED", "REJECTED", "REMOVED", "RESTORED"]),
  reason: z.string().trim().max(500).nullish().transform((v) => v || null),
}).refine((m) => m.decision === "APPROVED" || m.decision === "RESTORED" || (m.reason?.length ?? 0) >= 5, { message: "Tell the seller why, in at least 5 characters", path: ["reason"] });

export const SORTS = ["relevance", "newest", "price-asc", "price-desc"] as const;
const list = (v: unknown) => (typeof v === "string" ? v.split(",").filter(Boolean) : Array.isArray(v) ? v : []);
const rupees = z.coerce.number().min(0).max(MAX_PRICE_MINOR / 100).optional().catch(undefined);

/** Lenient on purpose: a stale or hand-edited URL should still show results. */
export const searchSchema = z.preprocess((raw) => {
  const input = { ...(raw as Record<string, unknown>) };
  const attributes: Record<string, unknown> = {};
  for (const key of Object.keys(input)) {
    if (key.startsWith("a.")) { attributes[key.slice(2)] = input[key]; delete input[key]; }
    else if (input[key] === "") delete input[key];
  }
  return { ...input, attributes };
}, z.object({
  q: z.string().trim().max(120).optional().catch(undefined),
  category: z.string().max(60).optional().catch(undefined),
  min: rupees,
  max: rupees,
  condition: z.preprocess(list, z.array(z.enum(ItemCondition)).catch([])),
  city: z.string().max(60).optional().catch(undefined),
  radius: z.coerce.number().int().min(0).max(500).optional().catch(undefined),
  negotiable: z.stringbool().optional().catch(undefined),
  online: z.stringbool().optional().catch(undefined),
  within: z.coerce.number().int().min(1).max(365).optional().catch(undefined),
  seller: z.string().max(40).optional().catch(undefined),
  attributes: z.record(z.string(), z.string().max(100)).catch({}),
  sort: z.enum(SORTS).default("relevance").catch("relevance"),
  page: z.coerce.number().int().min(1).max(200).default(1).catch(1),
  pageSize: z.coerce.number().int().min(1).max(48).default(24).catch(24),
}));
export type SearchInput = z.output<typeof searchSchema>;
