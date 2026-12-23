export const MEDIA_LIMITS = {
  /** Vercel functions accept at most 4.5 MB per request; the browser downsizes before sending. */
  imageBytes: 4 * 1024 * 1024,
  videoBytes: 50 * 1024 * 1024,
  imagesPerListing: 10,
  videosPerListing: 1,
} as const;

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
