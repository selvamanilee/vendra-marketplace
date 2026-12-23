# Production readiness

Ticked items were built and checked by automated tests or in a browser. Open items need accounts, people or decisions that the repository cannot provide.

## Must be done before launch

### Legal
- [ ] An Indian lawyer reviews all seven policies. They are **drafts**, and each public page says so until an administrator marks it as reviewed.
- [ ] Decide who the seller of record is, and check the duties that follow from the Consumer Protection (E-Commerce) Rules, the IT Rules for intermediaries, the DPDP Act and GST (including tax collected at source). Connecting buyers and sellers does not remove the platform's own duties.
- [ ] Name a grievance officer and confirm the reply deadlines (defaults: 24 hours and 15 days).
- [ ] Confirm how long to keep orders, consents and audit entries.
- [ ] Have counsel and the payment provider confirm the split-settlement setup.

### Payments
The adapters follow the types in the providers' official SDKs and are tested against a local server that imitates them. **They have never run against Razorpay or Cashfree.** In the sandbox, check:
- [ ] A payment succeeds, fails, and is abandoned
- [ ] The webhook arrives and its signature is accepted, including Razorpay's event ID header
- [ ] The seller's share and the fee settle as expected
- [ ] A full and a partial refund take the right amount back from the seller (Razorpay `reverse_all`, Cashfree `refund_splits`)
- [ ] Reconciliation repairs a payment whose webhook was switched off
- [ ] Run reconciliation every 10 minutes (needs Vercel Pro)

### Services never used from this repository
- [ ] Resend delivers from your domain (SPF, DKIM, DMARC)
- [ ] Photo and **video** upload to Vercel Blob; video uses a separate direct upload
- [ ] Push notifications on a real Android phone and an installed iPhone app
- [ ] Google sign-in, if you use it
- [ ] First deployment on Vercel, and first GitHub Actions run

### Security and operations
- [ ] Second factor for staff, or an identity provider in front of `/admin`
- [ ] Database backups on, and one restore tested
- [ ] Error alerts and an uptime monitor
- [ ] Outside penetration test
- [ ] Load test with realistic data; nothing here has been measured under load
- [ ] Final brand name, trademark check, domain and icons

## Built and checked

- [x] Sign-up, confirmation, reset, sign-out everywhere, suspension
- [x] Separate buyer, seller, moderator and administrator access
- [x] Listing, review, search, wishlist, chat, offers, orders, reviews
- [x] Payment logic: verification, idempotency, late and wrong payments, refunds, reconciliation (imitated provider)
- [x] Reports, complaints, consent, audit log, data export, account deletion
- [x] WCAG 2.2 A and AA rules that axe can test, on 34 pages in both themes. A manual screen-reader pass is still worth doing
- [x] No sideways scrolling from 320 px
- [x] Offline page and installable app manifest
- [x] A clean clone installs, type-checks and builds without secrets
