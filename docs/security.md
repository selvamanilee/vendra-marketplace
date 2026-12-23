# Security and privacy

## Controls

| Risk | Control | Where |
| --- | --- | --- |
| Stolen passwords | scrypt hashes; at least 10 characters; the same work and reply for unknown accounts | `lib/crypto.ts` |
| Guessing | Limits per address and network, per network, and per address | `auth.ts` |
| Stolen sessions | HttpOnly cookie holding only an id and a version. The person and roles are read from the database on every request, so suspension, password change and "sign out everywhere" work at once | `lib/session.ts` |
| Reset and confirmation links | Random, single use, expiring, stored as hashes | `modules/identity` |
| Reaching someone else's data | Permission and ownership checks in every service. Other people's records answer 404 | `modules/*/service.ts` |
| Cross-site requests | SameSite cookies and an origin check on every write | `lib/http.ts` |
| Script injection | Content security policy with a nonce per page; React escaping; policies render as Markdown without HTML | `proxy.ts` |
| SQL injection | Prisma, and parameterised raw queries only | |
| Harmful uploads | Type judged by content. Images are re-encoded, which removes location data. Size and count limits | `modules/media` |
| Forged payment results | See below | `modules/payments` |
| Double submission | Idempotency keys, row locks and unique indexes | `lib/http.ts` |
| Spam and scraping | Limits per person or network, kept in Postgres | `lib/rate-limit.ts` |
| Open redirects | Only same-site paths survive | `identity/domain.ts` |
| Leaks in logs | The logger redacts secrets and contact details. IP addresses are stored only as keyed hashes | `lib/logger.ts` |
| Disputes about staff actions | Append-only audit log | `modules/audit` |

## Payments

- A browser cannot mark anything as paid. The server confirms amount, currency and status with the provider.
- Webhook signatures are compared in constant time over the raw body. Repeated events change nothing.
- A wrong amount stops the order for an administrator. A payment that arrives after the window is refunded.
- Card, UPI and bank details never reach the platform.

## Roles

| | Buyer | Seller | Moderator | Administrator |
| --- | --- | --- | --- | --- |
| Buying portal | yes | | | |
| Selling portal | | yes | | |
| Review listings, reports, complaints and reviews | | | yes | yes |
| People, orders, payments, categories, policies, settings, audit | | | | yes |

One person can hold several roles. The last administrator cannot be removed.

## Privacy

- **Consent** is recorded for each policy version, with time and source, and cannot be edited. Marketing consent is separate and off by default.
- **Access and deletion:** people can download their data and delete their account in Settings.
- **Phone numbers and addresses** appear only to the other side of a confirmed order.
- **Notification emails and push messages** show up to the first 140 characters of a chat message. People can turn both off in Settings.

## Known gaps

- No second factor for staff. Add it, or put `/admin` behind an identity provider, before several people have access.
- No malware scan for videos. Only their container format is checked.
- Rate limits use the client address that Vercel provides. Behind another proxy, make sure that it overwrites `x-real-ip`.
- `npm audit` reports four high-severity findings in packages that the Prisma command-line tool uses (`effect`, `mysql2`). The running app does not load them, and the only offered fix is Prisma 8.
- No outside penetration test has been done.

## If something goes wrong

1. Rotate the affected key at the provider, then in Vercel, and deploy. Changing `AUTH_SECRET` signs everyone out.
2. Suspend affected accounts in Administration, People.
3. Export the audit log for the period.
4. Ask counsel about reporting. Indian rules (CERT-In directions, the DPDP Act) set short deadlines for some incidents.
