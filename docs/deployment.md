# Deployment on Vercel

## 1. Services

| Service | Needed for | Setting |
| --- | --- | --- |
| PostgreSQL 16+ (Neon, Supabase or other) close to your users | Everything | `DATABASE_URL` (pooled), `DIRECT_DATABASE_URL` (direct, for migrations; Neon's `DATABASE_URL_UNPOOLED` also works) |
| Vercel Blob store with public access | Photos and videos | `BLOB_READ_WRITE_TOKEN` (added when you connect the store) |
| Resend, with a verified domain | Confirmation, reset and order emails | `RESEND_API_KEY`, `EMAIL_FROM` |
| Razorpay with Route, or Cashfree with Easy Split | Online payment (optional) | see step 4 |
| VAPID keys | Push notifications (optional) | `VAPID_*` |
| Google OAuth client | Google sign-in (optional) | `AUTH_GOOGLE_*` |

## 2. Project

1. Import the repository in Vercel. `vercel.json` sets the build, the region and the daily jobs. The region is Singapore (`sin1`), to sit next to a Neon database there. If your database is in Mumbai, use `bom1`.
2. Add the settings from `.env.example`. Generate separate values for `AUTH_SECRET` and `CRON_SECRET`. Set `APP_URL` to the public address.
3. Give Preview deployments their own database and test keys. Never give them production secrets.
4. Deploy. A production build checks the settings, applies migrations, adds categories and draft policies, and then builds. It stops with a list if a required setting is missing.

For a trial site without email, set `DEPLOY_WITHOUT_EMAIL=1`. New members then cannot confirm their address, so they can look around but not buy or sell. Remove it once Resend is set up.

To show sample listings, set `SAMPLE_LISTINGS=add` and deploy. Every sample is marked "Sample" and says so in its description, and belongs to a "Sample seller". **Before real people use the site**, set it to `remove` and deploy again, then delete the setting.

Trial sign-ins come from `TRIAL_ACCOUNTS` (format in `prisma/trial-accounts.ts`). Suspend them in Administration, People, before real people use the site.

## 3. First administrator

Run this once on your own computer, with the production `DATABASE_URL`:

```bash
ADMIN_EMAIL=you@example.com ADMIN_PASSWORD='a long passphrase' DATABASE_URL='postgresql://…' npm run admin:create
```

Sign in and fill in Administration, Settings: company, grievance officer, listing review and order rules. Then review Administration, Policies.

## 4. Online payments

The seller's share is split at the provider, so the provider must enable **Route** (Razorpay) or **Easy Split** (Cashfree) for your business. Both need approval.

1. Add test keys first: `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET`, or `CASHFREE_APP_ID`, `CASHFREE_SECRET_KEY`, `CASHFREE_ENV=sandbox`.
2. In the provider's dashboard, add the webhook `https://YOUR-DOMAIN/api/v1/webhooks/razorpay` (or `/cashfree`) for payment and refund events.
3. A seller asks for online payments in their portal. Create their linked account in the provider's dashboard. When the provider has verified them, paste its ID in Administration, Payout accounts.
4. Work through the payment section of [production readiness](production-readiness.md) before you switch to live keys.

## 5. Scheduled jobs

| Job | Does | Set to |
| --- | --- | --- |
| `/api/cron/maintenance` | Expires requests, orders and listings; completes old orders; cleans up | Daily |
| `/api/cron/reconcile` | Compares open payments and refunds with the provider | Daily |

Daily is the most that Vercel's Hobby plan allows. On Pro, change `reconcile` to `*/10 * * * *` and `maintenance` to `0 * * * *` in `vercel.json`. **Do this before taking real payments**: a missed webhook otherwise waits up to a day, unless the buyer reopens the order page.

## 6. Checking and undoing

- Point an uptime monitor at `/api/health`.
- Logs are JSON lines. Alert on `"level":"error"`.
- To undo a release, promote the previous deployment in Vercel. Migrations are not undone, so keep each one compatible with the previous release.

## Elsewhere

`npm run build && npm start` works on any Node 22 host. Set the same variables and call the two jobs with the bearer secret. The app stores files only in Vercel Blob; for S3 or R2, replace `src/integrations/storage`.
