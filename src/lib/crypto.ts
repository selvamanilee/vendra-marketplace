import "server-only";
import { createHash, createHmac, randomBytes, randomInt, scrypt, timingSafeEqual } from "node:crypto";
import { env } from "@/config/env";

// OWASP-recommended scrypt parameters (32 MiB per hash).
const N = 2 ** 15, R = 8, P = 3, KEY = 32;

function derive(password: string, salt: Buffer, n: number, r: number, p: number): Promise<Buffer> {
  return new Promise((resolve, reject) =>
    scrypt(password.normalize("NFKC"), salt, KEY, { N: n, r, p, maxmem: 256 * n * r }, (e, k) => (e ? reject(e) : resolve(k))),
  );
}

export async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(16);
  const key = await derive(password, salt, N, R, P);
  return ["scrypt", N, R, P, salt.toString("base64"), key.toString("base64")].join("$");
}

const DUMMY = `scrypt$${N}$${R}$${P}$${Buffer.alloc(16).toString("base64")}$${Buffer.alloc(KEY).toString("base64")}`;

/** Does the same work when there is no stored hash, so response time does not reveal accounts. */
export async function verifyPassword(password: string, stored: string | null | undefined): Promise<boolean> {
  const [, n, r, p, salt, key] = (stored ?? DUMMY).split("$");
  const expected = Buffer.from(key!, "base64");
  const actual = await derive(password, Buffer.from(salt!, "base64"), Number(n), Number(r), Number(p));
  return timingSafeEqual(actual, expected) && Boolean(stored);
}

export const sha256 = (value: string) => createHash("sha256").update(value).digest("hex");
export const randomToken = () => randomBytes(32).toString("base64url");

/** Pseudonymises an IP address so abuse can be correlated without storing the address. */
export function hashIp(ip: string | null | undefined): string | null {
  return ip ? createHmac("sha256", env().AUTH_SECRET).update(`ip:${ip}`).digest("hex").slice(0, 32) : null;
}

export function safeEqual(a: string, b: string): boolean {
  const x = Buffer.from(a), y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
}

const ALPHABET = "23456789ABCDEFGHJKLMNPQRSTUVWXYZ";
export function readableCode(prefix: string, length = 8): string {
  return `${prefix}-${Array.from({ length }, () => ALPHABET[randomInt(ALPHABET.length)]).join("")}`;
}

export function slugify(text: string): string {
  return text.toLowerCase().normalize("NFKD").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 60) || "item";
}
