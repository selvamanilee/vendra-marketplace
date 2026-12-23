import { z } from "zod";

export const CATEGORY_ICONS = [
  "smartphone", "laptop", "tv", "sofa", "car", "bike", "shirt", "book", "dumbbell", "baby", "camera", "music", "wrench", "leaf", "gem", "package",
] as const;

export const attributeSchema = z.object({
  key: z.string().regex(/^[a-z][a-zA-Z0-9]{1,30}$/, "Use letters and digits, starting with a lowercase letter"),
  label: z.string().trim().min(1).max(40),
  type: z.enum(["text", "number", "select"]),
  options: z.array(z.string().trim().min(1).max(60)).max(60).default([]),
  unit: z.string().trim().max(12).optional(),
  required: z.boolean().default(false),
  filterable: z.boolean().default(false),
}).refine((a) => a.type !== "select" || a.options.length > 1, { message: "A choice list needs at least two options", path: ["options"] });
export type CategoryAttribute = z.output<typeof attributeSchema>;

export const attributesSchema = z.array(attributeSchema).max(20)
  .refine((a) => new Set(a.map((x) => x.key)).size === a.length, "Each attribute needs a different key");

/** Reads the JSON column defensively: a malformed row yields no attributes instead of a crash. */
export const parseAttributes = (json: unknown): CategoryAttribute[] => attributesSchema.catch([]).parse(json);

export const categorySchema = z.object({
  name: z.string().trim().min(2).max(60),
  slug: z.string().trim().regex(/^[a-z0-9]+(-[a-z0-9]+)*$/, "Use lowercase letters, digits and hyphens").max(60),
  description: z.string().trim().max(200).nullish().transform((v) => v || null),
  icon: z.enum(CATEGORY_ICONS).default("package"),
  parentId: z.string().nullish().transform((v) => v || null),
  position: z.coerce.number().int().min(0).max(999).default(0),
  isActive: z.boolean().default(true),
  attributes: attributesSchema.default([]),
});
