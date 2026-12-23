import "server-only";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient, type Prisma } from "@/generated/prisma/client";
import { env } from "@/config/env";

function create() {
  return new PrismaClient({
    // Small pool: every serverless instance has its own. Use a pooled DATABASE_URL in production.
    adapter: new PrismaPg({ connectionString: env().DATABASE_URL, max: 5, idleTimeoutMillis: 10_000 }),
    transactionOptions: { maxWait: 5_000, timeout: 15_000 },
  });
}

const store = globalThis as unknown as { prisma?: PrismaClient };

/** Created on first use so that `next build` never needs a database. */
export const db: PrismaClient = new Proxy({} as PrismaClient, {
  get(_, key) {
    store.prisma ??= create();
    const value = Reflect.get(store.prisma, key);
    return typeof value === "function" ? value.bind(store.prisma) : value;
  },
});

export type Tx = Prisma.TransactionClient;

export function isUniqueViolation(error: unknown): boolean {
  return typeof error === "object" && error !== null && (error as { code?: string }).code === "P2002";
}
