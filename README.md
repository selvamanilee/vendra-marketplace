# vendra-marketplace

A marketplace to buy and sell new and used things in India. Buyers and sellers talk, agree a price, and pay in person or online through a licensed provider. "Vendra" is a placeholder brand: change it with environment variables.

It is one Next.js application with four parts: the public marketplace, a buyer portal, a seller portal and an administration portal.

## Run it locally

You need Node 22 and PostgreSQL 16 or newer.

```bash
npm install
cp .env.example .env
```

In `.env`, set `DATABASE_URL`, and set `AUTH_SECRET` to the output of `openssl rand -base64 32`. Then:

```bash
npm run db:deploy
npm run db:seed:demo
npm run dev
```

Open http://localhost:3000. The demo command prints sign-in details for a buyer, sellers, a moderator and an administrator. It only runs against a local database.

Without provider keys, development writes emails to `.data/mail`, stores uploads in `.data/uploads` and hides online payment. Production never does this.

## Commands

| Command | What it does |
| --- | --- |
| `npm run dev` | Development server |
| `npm run build`, `npm start` | Production build and server |
| `npm run lint`, `npm run typecheck` | Static checks, including the layering rules |
| `npm test` | Unit and integration tests. Needs a database whose name contains `test` (`TEST_DATABASE_URL`) |
| `npm run test:e2e` | Browser tests against the production build. Run `npm run build` first. Needs `E2E_DATABASE_URL`; the tests delete and rebuild that database |
| `npm run db:seed` | Categories and draft policies. Safe to repeat |
| `npm run db:samples -- add` (or `remove`) | Clearly marked sample listings for a trial site |
| `npm run samples:photos` | Fetches and watermarks the sample photographs listed in `prisma/photo-products.json` |
| `npm run admin:create` | Makes the first administrator from `ADMIN_EMAIL` and `ADMIN_PASSWORD` |
| `npm run env:check` | Lists missing production settings |

## Documentation

- [Architecture](docs/architecture.md)
- [Database](docs/database.md)
- [API](docs/api.md)
- [Security and privacy](docs/security.md)
- [Deployment](docs/deployment.md)
- [Production readiness](docs/production-readiness.md): read this before you launch
- [Progress](docs/progress.md)
