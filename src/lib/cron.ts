import "server-only";
import type { NextRequest } from "next/server";
import { env } from "@/config/env";
import { safeEqual } from "./crypto";
import { AppError } from "./errors";

/** Vercel sends CRON_SECRET as a bearer token. Without a configured secret, nobody gets in. */
export function assertCron(req: NextRequest) {
  const secret = env().CRON_SECRET;
  if (!secret || !safeEqual(req.headers.get("authorization") ?? "", `Bearer ${secret}`)) throw new AppError("UNAUTHENTICATED", "Not allowed.");
}
