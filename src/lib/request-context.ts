import "server-only";
import { headers } from "next/headers";
import { hashIp } from "./crypto";

/** Vercel overwrites these headers at the edge, so a client cannot spoof them there. */
export function clientIp(h: Headers): string {
  return h.get("x-real-ip") ?? h.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "unknown";
}

async function current(): Promise<Headers | null> {
  try {
    return await headers();
  } catch {
    return null; // cron, scripts and tests run outside a request
  }
}

export async function requestIpHash(): Promise<string | null> {
  const h = await current();
  return h ? hashIp(clientIp(h)) : null;
}

export async function requestUserAgent(): Promise<string | null> {
  return (await current())?.get("user-agent")?.slice(0, 300) ?? null;
}
