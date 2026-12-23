import "server-only";
import path from "node:path";
import { z } from "zod";

const optional = z.string().trim().transform((v) => v || undefined).optional();

const schema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  DATABASE_URL: z.string().min(1, "DATABASE_URL is required"),
  APP_URL: optional,
  VERCEL_PROJECT_PRODUCTION_URL: optional,
  VERCEL_URL: optional,
  VERCEL_ENV: optional,
  AUTH_SECRET: z.string().min(16, "AUTH_SECRET must be at least 16 characters"),
  CRON_SECRET: optional,
  AUTH_GOOGLE_ID: optional,
  AUTH_GOOGLE_SECRET: optional,
  RESEND_API_KEY: optional,
  EMAIL_FROM: optional,
  BLOB_READ_WRITE_TOKEN: optional,
  RAZORPAY_KEY_ID: optional,
  RAZORPAY_KEY_SECRET: optional,
  RAZORPAY_WEBHOOK_SECRET: optional,
  CASHFREE_APP_ID: optional,
  CASHFREE_SECRET_KEY: optional,
  CASHFREE_ENV: z.preprocess((v) => v || undefined, z.enum(["sandbox", "production"]).default("sandbox")),
  VAPID_PUBLIC_KEY: optional,
  VAPID_PRIVATE_KEY: optional,
  VAPID_SUBJECT: optional,
  /** Test-only: points the gateway adapters at a local contract server. Ignored on Vercel. */
  PAYMENTS_TEST_BASE_URL: optional,
  /** Lets a local production build use disk storage and file email. Ignored on Vercel. */
  ALLOW_LOCAL_DRIVERS: optional,
});

export type Env = z.infer<typeof schema>;
let cached: Env | undefined;

export function env(): Env {
  if (cached) return cached;
  const parsed = schema.safeParse(process.env);
  if (!parsed.success) {
    throw new Error(`Invalid environment:\n${parsed.error.issues.map((i) => `  ${i.path.join(".")}: ${i.message}`).join("\n")}`);
  }
  return (cached = parsed.data);
}

export function appUrl(path = ""): string {
  const e = env();
  const host = e.VERCEL_ENV === "production" ? e.VERCEL_PROJECT_PRODUCTION_URL : e.VERCEL_URL;
  const origin = e.APP_URL ?? (host ? `https://${host}` : "http://localhost:3000");
  return origin.replace(/\/$/, "") + path;
}

/** Local disk and file-based drivers are for development and tests, never for a deployment. */
export function localDriversAllowed(): boolean {
  const e = env();
  if (process.env.VERCEL) return false;
  return e.NODE_ENV !== "production" || e.ALLOW_LOCAL_DRIVERS === "1";
}

export const localDataDir = () => path.resolve(/* turbopackIgnore: true */ process.cwd(), process.env.LOCAL_DATA_DIR || ".data");
