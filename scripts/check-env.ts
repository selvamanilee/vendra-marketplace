/** Lists what a deployment is missing. Exits non-zero when something required is absent. */
import "dotenv/config";

const has = (...keys: string[]) => keys.every((k) => process.env[k]);
/** Set only for a trial site. People can then not confirm an address, reset a password or get notices by email. */
const withoutEmail = process.env.DEPLOY_WITHOUT_EMAIL === "1";
const checks: [string, boolean, boolean][] = [
  ["Database (DATABASE_URL)", has("DATABASE_URL"), true],
  ["Sessions (AUTH_SECRET, 32+ characters)", (process.env.AUTH_SECRET ?? "").length >= 32, true],
  ["Public address (APP_URL)", has("APP_URL") || has("VERCEL_PROJECT_PRODUCTION_URL"), true],
  ["Scheduled jobs (CRON_SECRET)", has("CRON_SECRET"), true],
  ["Email (RESEND_API_KEY, EMAIL_FROM)", has("RESEND_API_KEY", "EMAIL_FROM"), !withoutEmail],
  ["Uploads (BLOB_READ_WRITE_TOKEN)", has("BLOB_READ_WRITE_TOKEN"), true],
  ["Razorpay (key id, key secret, webhook secret)", has("RAZORPAY_KEY_ID", "RAZORPAY_KEY_SECRET", "RAZORPAY_WEBHOOK_SECRET"), false],
  ["Cashfree (app id, secret key)", has("CASHFREE_APP_ID", "CASHFREE_SECRET_KEY"), false],
  ["Web push (VAPID keys, subject)", has("VAPID_PUBLIC_KEY", "VAPID_PRIVATE_KEY", "VAPID_SUBJECT"), false],
  ["Google sign-in (client id, secret)", has("AUTH_GOOGLE_ID", "AUTH_GOOGLE_SECRET"), false],
];
for (const [name, ok, required] of checks) console.log(`${ok ? "ok      " : required ? "MISSING " : "optional"}  ${name}`);
process.exit(checks.some(([, ok, required]) => required && !ok) ? 1 : 0);
