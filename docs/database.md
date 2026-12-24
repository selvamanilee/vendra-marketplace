# Database

PostgreSQL 16 or newer, through Prisma. The schema is [`prisma/schema.prisma`](../prisma/schema.prisma) and the history is in `prisma/migrations`. The migration needs the `pg_trgm` extension, which hosted providers include.

| Area | Tables |
| --- | --- |
| People | `User`, `Account`, `AuthToken`, `SellerProfile`, `SellerPayoutAccount`, `Address`, `UserBlock` |
| Catalogue | `Category`, `Listing`, `MediaAsset`, `ModerationAction`, `ListingDailyStat`, `WishlistItem`, `RecentlyViewed` |
| Talking and buying | `Conversation`, `Message`, `PurchaseRequest`, `Order`, `OrderEvent`, `Review` |
| Money | `Payment`, `Refund`, `WebhookEvent`, `ReconciliationRun` |
| Trust and legal | `Report`, `Complaint`, `ComplaintUpdate`, `PolicyDocument`, `ConsentRecord`, `AuditLog` |
| Platform | `Notification`, `NotificationSettings`, `PushSubscription`, `Setting`, `RateLimit`, `IdempotencyKey` |

One `User` can hold several roles. `SellerProfile` exists only for sellers.

## Rules the database enforces itself

- One open payment per order, one pending request per buyer and listing, and one published version per policy (partial unique indexes).
- An order's total equals price times quantity, its fee is within the total, and its buyer is not its seller.
- Stock is never negative; prices, payments and refunds are positive; ratings are 1 to 5.
- `AuditLog` rows cannot be changed or deleted, and `ConsentRecord` rows cannot be changed (triggers).
- A trigger keeps each listing's search text current.

## Changing the schema

```bash
npm run db:migrate -- --name what_changed
```

Commit the new folder. CI fails if the schema and the migrations differ. Production applies migrations during deployment, before the new code goes live, so add columns first and remove old ones in a later release.

## Keeping and deleting

- Deleting an account removes the profile, contact details, addresses, tokens and history, and renames the person to "Deleted user". Orders, payments, consents and audit entries stay as transaction records. **Have counsel confirm how long.**
- The daily job removes spent tokens, rate-limit counters, idempotency keys after 7 days, viewing history after 90, notifications after 180, and uploads that no listing uses.
- Backups come from the database provider. Turn on point-in-time recovery and test a restore.

## Listing photos

`MediaAsset.view` says what a photo shows, and `SPIN` rows, in `position` order, are the frames of the 360° view. `marks` holds the damage a seller pointed out. A change to photos, views or marks sends a live listing back to review. Listings from before the five-photo rule stay live and can change their price, but need five photos at their next content change. Photos uploaded before the watermark was added do not have one. `credit` names the author and licence of sample photographs, see [photo credits](photo-credits.md).
