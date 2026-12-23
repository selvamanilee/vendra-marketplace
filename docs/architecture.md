# Architecture

One Next.js application (App Router) and one PostgreSQL database: a modular monolith. Each business area is a module with a narrow public surface, so a module can move to its own service later without a rewrite.

## Layers

```
src/app (pages)            src/app/api (REST routes)
        \                      /
         src/modules/*/service.ts      use cases: permissions, transactions, audit
           |            |          \
   domain.ts     repository.ts   src/integrations/*
   pure rules    shared queries  Razorpay, Cashfree, email, storage, push
                       |
                  src/lib/db.ts (Prisma)
```

| Layer | May | May not |
| --- | --- | --- |
| Pages, components | Call services (pages), call the REST API (components) | Touch the database or decide a business rule |
| API routes | Declare schema, limits and sign-in; call one service | Contain logic |
| `service.ts` | Check permissions, run transactions, call integrations | Trust that a caller checked anything |
| `domain.ts` | Decide, as pure functions | Do I/O |
| Integrations | Speak to one outside system behind an interface | Know about orders or people |

ESLint enforces the import rules (`eslint.config.mjs`).

## Modules

`identity`, `sellers`, `addresses`, `categories`, `listings`, `media`, `wishlist`, `messaging`, `requests` (purchase requests), `orders`, `payments`, `reviews`, `notifications`, `reports`, `complaints`, `policies`, `settings`, `analytics`, `audit`, `maintenance`.

## One request

`src/lib/http.ts` wraps every REST route in the same order: same-origin check for writes, session, rate limit, policy consent, validation (Zod), idempotency where declared, service call, one error format.

Pages call `requirePage(path, permission)`. Services check the permission again. The page check is for navigation; the service check is the security boundary.

## Orders

```
AWAITING_PAYMENT --verified payment--> CONFIRMED --seller--> DISPATCHED --buyer or time--> COMPLETED
       |  \--window closes--> EXPIRED      |                     |
       \-------- cancel --------> CANCELLED <---- (admin only) --/
```

- **Direct:** the buyer sends a request, the seller accepts, and an order opens as `CONFIRMED`. They settle outside the platform. The seller can record that they were paid; the platform does not verify it and says so.
- **Online:** the order starts as `AWAITING_PAYMENT` and reserves stock.
- Stock changes in the same transaction as the order, under a row lock.

## Online payments

1. The server opens an order at the provider. It includes the split: the seller's share goes to their own linked account, and the fee goes to the platform.
2. The buyer pays in the provider's window.
3. The browser only says "the window closed". The server asks the provider what happened. A signed webhook does the same, and so does the reconciliation job. All three lead to `applyPaymentState`, which is idempotent and locks the order.
4. `decide()` picks the outcome: confirm, record a failure, refund a late payment, or hold a wrong amount for an administrator.

Refunds are written to the database before the provider is called, and carry a stable reference. A lost reply is therefore looked up, not repeated.

**The platform does not hold money.** There is no escrow, wallet or delayed release: `on_hold` is always false. Holding funds for others needs a licensed provider and legal arrangements.

Razorpay and Cashfree implement one interface (`src/integrations/payments`). The setting "First choice of provider" decides which is used when a seller has both.

## Other decisions

| Decision | Reason |
| --- | --- |
| Money is whole paise in integers, up to ₹2 crore | No rounding errors |
| Rate limits, idempotency keys and settings live in Postgres | Shared by all serverless instances; no second service to run |
| Search uses Postgres full text plus trigram matching | Good for hundreds of thousands of listings. `searchListings` is the only place to change |
| Chat polls while the tab is open | Serverless functions cannot hold sockets. A realtime provider can replace it behind `readMessages` |
| Prisma 7, not 8 | Version 8 was a rewrite without a matching stable client when this was built |
| Dates are stored in UTC and shown in IST | Set in `src/config/brand.ts` |

## Going global

Orders, payments and listings carry a currency. `src/config/brand.ts` holds locale, time zone, phone and postcode rules, and `src/config/locations.ts` holds cities. A second market needs a market column on listings, a market-aware config lookup, translations, tax rules and local policies. That is not built.
