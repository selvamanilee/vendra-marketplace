import { market } from "@/config/brand";

const date = new Intl.DateTimeFormat(market.locale, { day: "numeric", month: "short", year: "numeric", timeZone: market.timeZone });
const dateTime = new Intl.DateTimeFormat(market.locale, { day: "numeric", month: "short", year: "numeric", hour: "numeric", minute: "2-digit", timeZone: market.timeZone });
const number = new Intl.NumberFormat(market.locale);
const relative = new Intl.RelativeTimeFormat("en", { numeric: "auto" });

export const formatDate = (d: Date | string) => date.format(new Date(d));
export const formatDateTime = (d: Date | string) => dateTime.format(new Date(d));
export const formatNumber = (n: number) => number.format(n);

export function timeAgo(d: Date | string, now = Date.now()): string {
  const seconds = Math.round((new Date(d).getTime() - now) / 1000);
  const abs = Math.abs(seconds);
  if (abs < 45) return "just now";
  if (abs < 3600) return relative.format(Math.round(seconds / 60), "minute");
  if (abs < 86_400) return relative.format(Math.round(seconds / 3600), "hour");
  if (abs < 30 * 86_400) return relative.format(Math.round(seconds / 86_400), "day");
  return formatDate(d);
}

/** PENDING_REVIEW → Pending review */
export function humanize(value: string): string {
  const s = value.replace(/[_-]+/g, " ").toLowerCase();
  return s.charAt(0).toUpperCase() + s.slice(1);
}

export const pluralize = (n: number, one: string, many = `${one}s`) => `${formatNumber(n)} ${n === 1 ? one : many}`;
export const cn = (...parts: (string | false | null | undefined)[]) => parts.filter(Boolean).join(" ");
export const initials = (name: string) => name.split(/\s+/).slice(0, 2).map((p) => p[0]?.toUpperCase() ?? "").join("");
