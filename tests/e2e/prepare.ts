/** Rebuilds the end-to-end database: schema from the migrations, then the demo data. */
import { execFileSync } from "node:child_process";
import { rm } from "node:fs/promises";
import pg from "pg";

const url = new URL(process.env.DATABASE_URL!);
const name = url.pathname.slice(1);
if (!/^[a-z_]*e2e[a-z_]*$/.test(name)) throw new Error("Refusing to rebuild a database whose name does not contain “e2e”.");
await rm(process.env.LOCAL_DATA_DIR!, { recursive: true, force: true });
const admin = new pg.Client({ connectionString: Object.assign(new URL(url), { pathname: "/postgres" }).toString() });
await admin.connect();
await admin.query(`DROP DATABASE IF EXISTS "${name}" WITH (FORCE)`);
await admin.query(`CREATE DATABASE "${name}"`);
await admin.end();
execFileSync("npx", ["prisma", "migrate", "deploy"], { stdio: "pipe" });
execFileSync("npx", ["tsx", "--conditions=react-server", "prisma/seed-demo.ts"], { stdio: "pipe" });
// Farhan has finished onboarding with the payment provider, and takes online payments for one phone.
const db = new pg.Client({ connectionString: url.toString() });
await db.connect();
await db.query(`INSERT INTO "SellerPayoutAccount" ("id","sellerId","provider","status","providerAccountId","contactEmail","updatedAt") SELECT 'payout-farhan', u."id", 'RAZORPAY', 'ACTIVE', 'acc_farhan', u."email", now() FROM "User" u WHERE u."email" = 'farhan@demo.test'`);
await db.query(`UPDATE "Listing" SET "allowOnline" = true WHERE "title" LIKE 'Samsung Galaxy%' OR "title" LIKE 'Apple Watch%'`);
await db.end();
