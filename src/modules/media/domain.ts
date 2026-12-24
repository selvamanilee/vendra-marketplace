import { z } from "zod";
import { MediaView } from "@/generated/prisma/enums";

export const MEDIA_LIMITS = {
  /** Vercel functions accept at most 4.5 MB per request; the browser downsizes before sending. */
  imageBytes: 4 * 1024 * 1024,
  videoBytes: 50 * 1024 * 1024,
  /** Ordinary photos: the sides of the item, details and damage. */
  minPhotos: 5,
  imagesPerListing: 15,
  minSpinFrames: 8,
  spinFrames: 24,
  marksPerPhoto: 8,
  videosPerListing: 1,
} as const;

export const VIEW_LABELS: Record<MediaView, string> = {
  FRONT: "Front", BACK: "Back", LEFT: "Left side", RIGHT: "Right side", TOP: "Top", BOTTOM: "Underside", DETAIL: "Close-up", DAMAGE: "Damage", SPIN: "360° view",
};
/** New photos are labelled in this order until the seller changes them. */
export const SUGGESTED_VIEWS: MediaView[] = ["FRONT", "BACK", "LEFT", "RIGHT", "DETAIL"];

const share = z.number().min(0).max(1).transform((n) => Math.round(n * 1000) / 1000);
export const markSchema = z.object({ x: share, y: share, note: z.string().trim().min(3, "Say what the damage is").max(120) });
export const mediaDetailSchema = z.object({ view: z.enum(MediaView).nullable().default(null), marks: z.array(markSchema).max(MEDIA_LIMITS.marksPerPhoto).default([]) });
export type Mark = z.output<typeof markSchema>;
export type MediaDetail = z.output<typeof mediaDetailSchema>;
/** Reads the JSON column defensively. */
export const parseMarks = (json: unknown): Mark[] => z.array(markSchema).catch([]).parse(json);

/** What is wrong with a set of photos, or null. Checked whenever a listing is published or stays published. */
export function photoProblem(images: { view: MediaView | null; marks: unknown }[]): string | null {
  const spin = images.filter((i) => i.view === "SPIN").length;
  const photos = images.length - spin;
  if (photos < MEDIA_LIMITS.minPhotos) return `Add at least ${MEDIA_LIMITS.minPhotos} photos: front, back, both sides and a close-up. You have ${photos}.`;
  if (spin && spin < MEDIA_LIMITS.minSpinFrames) return `A 360° view needs at least ${MEDIA_LIMITS.minSpinFrames} pictures. Add more or remove it.`;
  if (images.some((i) => i.view === "DAMAGE" && !parseMarks(i.marks).length)) return "Mark where the damage is on each damage photo.";
  return null;
}

export const VIDEO_TYPES = { "video/mp4": "mp4", "video/webm": "webm", "video/quicktime": "mov" } as const;
export type VideoType = keyof typeof VIDEO_TYPES;

/** Identifies a file by its content. The name and declared type are attacker-controlled. */
export function sniff(b: Uint8Array): "image/jpeg" | "image/png" | "image/webp" | VideoType | null {
  const ascii = (from: number, to: number) => String.fromCharCode(...b.subarray(from, to));
  if (b.length < 12) return null;
  if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return "image/jpeg";
  if (b[0] === 0x89 && ascii(1, 4) === "PNG") return "image/png";
  if (ascii(0, 4) === "RIFF" && ascii(8, 12) === "WEBP") return "image/webp";
  if (ascii(4, 8) === "ftyp") return ascii(8, 10) === "qt" ? "video/quicktime" : "video/mp4";
  if (b[0] === 0x1a && b[1] === 0x45 && b[2] === 0xdf && b[3] === 0xa3) return "video/webm";
  return null;
}
