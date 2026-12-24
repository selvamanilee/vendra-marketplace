# REST API

Base path `/api/v1`. The web app uses this same API, so everything here is in use. The Zod schemas in `src/modules/*/schemas.ts` define the exact fields.

## Conventions

- **Sign-in:** the Auth.js session cookie. Every route needs it unless the notes say "public".
- **Writes** must come from the site's own origin, with `Content-Type: application/json` (uploads use multipart).
- **Success:** `{ "ok": true, "data": … }`. **Failure:** `{ "ok": false, "error": { "code", "message", "fields"? } }`. Messages are safe to show, and `fields` maps a field name to its problem.
- **Money:** responses use whole paise in names ending in `Minor`. Requests take rupees, such as `price: 1250.50`.
- **Lists** take `page` and `pageSize` and return `items`, `total`, `page` and `pages`.
- **Idempotency-Key:** a header of 8 to 100 characters, required where noted. Repeating the key returns the first result. Reusing it with other data gives `409`.
- **Limits:** 60 writes or 240 reads a minute per person unless noted. Over the limit: `429` with `Retry-After`.

| Code | Status | Meaning |
| --- | --- | --- |
| `VALIDATION` | 422 | Fix the listed fields |
| `UNAUTHENTICATED` | 401 | Sign in |
| `FORBIDDEN` | 403 | The role does not allow it |
| `CONSENT_REQUIRED` | 403 | Accept the current policies first |
| `EMAIL_UNVERIFIED` | 403 | Confirm the email address first |
| `NOT_FOUND` | 404 | Missing, or not yours |
| `CONFLICT` | 409 | The state changed, or the action is not possible now |
| `RATE_LIMITED` | 429 | Wait |
| `UNAVAILABLE` | 503 | An outside service is down or not set up |
| `INTERNAL` | 500 | Our fault; includes `requestId` |

## Accounts

| Method | Path | Purpose | Notes | Limit |
| --- | --- | --- | --- | --- |
| `POST` | `/auth/forgot-password` | Email a reset link. Same reply for unknown addresses | public | 10 per 60 min |
| `POST` | `/auth/register` | Create a buyer account | public | 10 per 60 min |
| `POST` | `/auth/resend-verification` | Send the confirmation link again |  | 4 per 60 min |
| `POST` | `/auth/reset-password` | Set a new password with a token | public | 10 per 15 min |
| `POST` | `/auth/verify-email` | Confirm an address with a token | public | 20 per 15 min |
| `PUT` | `/me/addresses/:id` | Save |  |  |
| `DELETE` | `/me/addresses/:id` | Delete |  |  |
| `GET` | `/me/addresses` | List |  |  |
| `POST` | `/me/addresses` | Save |  |  |
| `POST` | `/me/buying` | Add the buyer role |  |  |
| `GET` | `/me/consents` | Accepted, pending and marketing |  |  |
| `POST` | `/me/consents` | Accept policies, or change marketing consent |  |  |
| `GET` | `/me/export` | Download your data as JSON |  | 5 per 60 min |
| `GET` | `/me/notification-settings` | Read |  |  |
| `PUT` | `/me/notification-settings` | Change |  |  |
| `POST` | `/me/password` | Change the password; signs out other devices |  | 6 per 15 min |
| `POST` | `/me/push-subscriptions` | Turn on push |  |  |
| `DELETE` | `/me/push-subscriptions` | Turn off push |  |  |
| `GET` | `/me/recently-viewed` | List |  |  |
| `DELETE` | `/me/recently-viewed` | Clear |  |  |
| `GET` | `/me` | The signed-in person |  |  |
| `PATCH` | `/me` | Change name and phone |  |  |
| `DELETE` | `/me` | Delete the account |  | 5 per 60 min |
| `DELETE` | `/me/sessions` | Sign out everywhere |  |  |
| `GET` | `/notifications` | List |  |  |
| `PATCH` | `/notifications` | Mark as read |  |  |
| `GET` | `/notifications/unread` | Counters |  |  |
| `PUT` | `/blocks/:id` | Block (PUT) or unblock (DELETE) a person |  |  |
| `DELETE` | `/blocks/:id` | Block (PUT) or unblock (DELETE) a person |  |  |

## Catalogue

| Method | Path | Purpose | Notes | Limit |
| --- | --- | --- | --- | --- |
| `GET` | `/categories` | Category tree with attributes | public |  |
| `POST` | `/listings/:id/actions` | `submit`, `pause`, `resume`, `renew`, `mark-sold`, `remove` |  |  |
| `GET` | `/listings/:id` | One of your listings |  |  |
| `PUT` | `/listings/:id` | Change. New content goes back to review |  |  |
| `POST` | `/listings/:id/view` | Count a view | public |  |
| `GET` | `/listings` | Search | public |  |
| `POST` | `/listings` | Create a draft, or publish with `submit` |  | 30 per 60 min |
| `GET` | `/search/suggest` | Search suggestions | public |  |
| `DELETE` | `/media/:id` | Delete an unused upload |  |  |
| `POST` | `/media` | Upload one image, or a video in development (multipart field `file`). Photos get the brand name as a watermark. `spin=1` marks a frame of a 360° view |  | 150 per 10 min |
| `POST` | `/media/video-token` | Token for a direct video upload to Blob |  | 60 per 10 min |
| `POST` | `/media/videos` | Register a video after the upload |  |  |
| `PUT` | `/wishlist/:id` | Save |  |  |
| `DELETE` | `/wishlist/:id` | Remove |  |  |
| `GET` | `/wishlist` | List |  |  |

## Talking and buying

| Method | Path | Purpose | Notes | Limit |
| --- | --- | --- | --- | --- |
| `GET` | `/conversations/:id/messages` | Messages, optionally only those `after` a time |  |  |
| `POST` | `/conversations/:id/messages` | Send |  | 30 per 1 min |
| `GET` | `/conversations` | Inbox |  |  |
| `POST` | `/conversations` | First message about a listing |  | 20 per 60 min |
| `POST` | `/purchase-requests/:id/response` | Accept or decline |  |  |
| `DELETE` | `/purchase-requests/:id` | Withdraw |  |  |
| `GET` | `/purchase-requests` | Requests you sent or received |  |  |
| `POST` | `/purchase-requests` | Ask to buy, with an optional offer | Idempotency-Key |  |
| `POST` | `/orders/:id/actions` | `dispatch`, `complete`, `mark-paid`, `cancel` |  |  |
| `POST` | `/orders/:id/payments` | Open checkout, or resume it |  | 15 per 5 min |
| `POST` | `/orders/:id/refunds` | Refund all or part (seller or administrator) | Idempotency-Key |  |
| `POST` | `/orders/:id/reviews` | Review the other side of a completed order |  |  |
| `GET` | `/orders/:id` | One order |  |  |
| `GET` | `/orders` | Your orders |  |  |
| `POST` | `/orders` | Buy at the listed price, paid online | Idempotency-Key |  |
| `POST` | `/payments/:id/sync` | Ask the provider what happened |  | 30 per 5 min |

## Selling

| Method | Path | Purpose | Notes | Limit |
| --- | --- | --- | --- | --- |
| `GET` | `/seller/analytics` | Views, sales and top listings |  |  |
| `GET` | `/seller/listings` | Your listings |  |  |
| `POST` | `/seller/payout-accounts` | Ask to accept online payment |  |  |
| `GET` | `/seller/profile` | Read |  |  |
| `POST` | `/seller/profile` | Become a seller |  |  |
| `PUT` | `/seller/profile` | Change |  |  |

## Reports, complaints and policies

| Method | Path | Purpose | Notes | Limit |
| --- | --- | --- | --- | --- |
| `GET` | `/reports` | Your reports |  |  |
| `POST` | `/reports` | Report a listing, person, review or message |  | 20 per 60 min |
| `POST` | `/complaints/reply` | Add to a complaint, by ticket and email | public | 10 per 60 min |
| `POST` | `/complaints` | File a complaint. No account needed | public | 5 per 60 min |
| `POST` | `/complaints/track` | Read a complaint, by ticket and email | public | 15 per 15 min |
| `GET` | `/policies` | Published policies | public |  |

## Administration

| Method | Path | Purpose | Notes | Limit |
| --- | --- | --- | --- | --- |
| `PUT` | `/admin/categories/:id` | Create or change a category and its attributes |  |  |
| `DELETE` | `/admin/categories/:id` | Delete an unused category |  |  |
| `GET` | `/admin/categories` | All categories with counts |  |  |
| `POST` | `/admin/categories` | Create or change a category and its attributes |  |  |
| `POST` | `/admin/complaints/:id` | Reply, add an internal note, or close |  |  |
| `POST` | `/admin/listings/:id/moderation` | Approve, reject, remove or restore, with a reason |  |  |
| `POST` | `/admin/payments/:id/resolve-mismatch` | Refund a payment whose amount was wrong |  |  |
| `POST` | `/admin/payments/reconcile` | Compare open payments with the provider |  | 6 per 10 min |
| `POST` | `/admin/payout-accounts/:id` | Connect, reject or disable a payout account |  |  |
| `PUT` | `/admin/policies/:id` | Change a draft |  |  |
| `POST` | `/admin/policies/:id` | `publish`, `mark-reviewed` or `delete-draft` |  |  |
| `POST` | `/admin/policies` | New draft version |  |  |
| `POST` | `/admin/reports/:id` | Start, resolve or dismiss |  |  |
| `POST` | `/admin/reviews/:id` | Hide or restore |  |  |
| `PUT` | `/admin/settings/:key` | `moderation`, `commerce`, `grievance` or `business` |  |  |
| `POST` | `/admin/users/:id/roles` | Grant or remove a staff role |  |  |
| `POST` | `/admin/users/:id/status` | Suspend or restore |  |  |

## Called by other systems

| Method | Path | Caller | Proof |
| --- | --- | --- | --- |
| `POST` | `/api/v1/webhooks/razorpay` | Razorpay | HMAC signature over the raw body |
| `POST` | `/api/v1/webhooks/cashfree` | Cashfree | HMAC signature over timestamp and raw body |
| `GET` | `/api/cron/maintenance`, `/api/cron/reconcile` | Vercel Cron | `Authorization: Bearer CRON_SECRET` |
| `GET` | `/api/health` | Uptime monitor | None. `200` when the database answers, otherwise `503` |
| any | `/api/auth/*` | Browser | Auth.js |

A webhook is stored once per provider event. Its content is only a hint: the server asks the provider for the real state before it changes an order.

### Photos on a listing

`POST /listings` and `PUT /listings/:id` take `mediaIds` (the order buyers see) and `mediaDetails`, an object keyed by media id:

```json
{ "mediaDetails": { "<id>": { "view": "DAMAGE", "marks": [{ "x": 0.25, "y": 0.5, "note": "Crack in the corner" }] } } }
```

`view` is `FRONT`, `BACK`, `LEFT`, `RIGHT`, `TOP`, `BOTTOM`, `DETAIL`, `DAMAGE`, `SPIN` or `null`. `x` and `y` run from 0 to 1 across the photo. To be published, a listing needs at least 5 photos besides `SPIN` frames, 8 to 24 frames if it has a 360° view, and at least one mark on every `DAMAGE` photo.
