import type { ListingStatus } from "@/generated/prisma/enums";

export type ListingAction = "submit" | "pause" | "resume" | "mark-sold" | "remove" | "renew";

const TRANSITIONS: Record<ListingAction, { from: ListingStatus[]; label: string }> = {
  submit: { from: ["DRAFT", "REJECTED"], label: "Publish" },
  pause: { from: ["ACTIVE"], label: "Pause" },
  resume: { from: ["PAUSED"], label: "Resume" },
  "mark-sold": { from: ["ACTIVE", "PAUSED"], label: "Mark as sold" },
  renew: { from: ["EXPIRED"], label: "Renew" },
  remove: { from: ["DRAFT", "PENDING_REVIEW", "ACTIVE", "PAUSED", "REJECTED", "EXPIRED", "SOLD"], label: "Delete" },
};

export const canTransition = (status: ListingStatus, action: ListingAction) => TRANSITIONS[action].from.includes(status);
export const availableActions = (status: ListingStatus) =>
  (Object.keys(TRANSITIONS) as ListingAction[]).filter((a) => canTransition(status, a)).map((action) => ({ action, label: TRANSITIONS[action].label }));

export const EDITABLE: ListingStatus[] = ["DRAFT", "PENDING_REVIEW", "ACTIVE", "PAUSED", "REJECTED", "EXPIRED"];
/** Reserved and sold items stay reachable so that links from orders and messages keep working. */
export const PUBLIC_STATUSES: ListingStatus[] = ["ACTIVE", "RESERVED", "SOLD"];

const fold = (s: string) => ` ${s.toLowerCase().normalize("NFKD").replace(/[^a-z0-9]+/g, " ").trim()} `;

/** Whole-word matches, so that "gun" does not flag "Gunnebo safe". */
export function flagKeywords(text: string, keywords: string[]): string[] {
  const haystack = fold(text);
  return keywords.filter((k) => fold(k).trim() && haystack.includes(fold(k)));
}

const CONTACT = [/(?:\+?91[\s-]?)?\b[6-9]\d{4}[\s-]?\d{5}\b/, /[\w.+-]+@[\w-]+\.[\w.]+/, /\bwa\.me\/|\bt\.me\//i];
export const containsContact = (text: string) => CONTACT.some((r) => r.test(text));

export function reviewFlags(listing: { title: string; description: string; priceMinor: number }, keywords: string[]): string[] {
  const text = `${listing.title} ${listing.description}`;
  return [
    ...flagKeywords(text, keywords).map((k) => `keyword:${k}`),
    ...(containsContact(text) ? ["contact-details"] : []),
    ...(listing.priceMinor < 1000 ? ["unusually-low-price"] : []),
  ];
}

/** Changing what is being sold needs a fresh review. Changing the price does not. */
export function needsReview(before: Record<string, unknown>, after: Record<string, unknown>): boolean {
  return ["title", "description", "categoryId", "condition", "attributes", "mediaIds", "mediaDetails"].some((k) => stable(before[k]) !== stable(after[k]));
}
const stable = (v: unknown): string =>
  v && typeof v === "object" && !Array.isArray(v) ? JSON.stringify(Object.entries(v).sort(([a], [b]) => a.localeCompare(b))) : JSON.stringify(v);

/** Sample listings with real photographs. The drawn ones say "Sample" in the picture itself. */
export const isPhotoSample = (l: { id: string }) => l.id.startsWith("sample-photo-");
