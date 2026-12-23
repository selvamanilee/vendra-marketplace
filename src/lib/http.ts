import "server-only";
import { NextResponse, type NextRequest } from "next/server";
import type { z, ZodType } from "zod";
import { appUrl } from "@/config/env";
import { sha256 } from "./crypto";
import { db, isUniqueViolation } from "./db";
import { AppError, conflict, invalid } from "./errors";
import { logger } from "./logger";
import { consume, type RateRule } from "./rate-limit";
import { clientIp } from "./request-context";
import { getActor } from "./session";
import { fieldErrors } from "./validation";
import type { Actor } from "@/modules/identity/domain";
import { pendingConsents } from "@/modules/policies/service";

export type ApiSuccess<T> = { ok: true; data: T };
export type ApiFailure = { ok: false; error: { code: string; message: string; fields?: Record<string, string>; requestId?: string } };
export type ApiResponse<T> = ApiSuccess<T> | ApiFailure;

const MAX_BODY = 512 * 1024;

type Auth = "public" | "user";
type Options<B extends ZodType, Q extends ZodType, A extends Auth> = {
  auth: A;
  body?: B;
  query?: Q;
  /** Defaults: 60 writes or 240 reads per minute per person. */
  rate?: RateRule;
  /** Requires an Idempotency-Key header and replays the first response for repeats. */
  idempotent?: string;
  /** The consent endpoints themselves must work before consent is given. */
  skipConsent?: boolean;
  status?: number;
};
type Context<B extends ZodType, Q extends ZodType, A extends Auth> = {
  req: NextRequest;
  params: Record<string, string>;
  body: z.output<B>;
  query: z.output<Q>;
  actor: A extends "user" ? Actor : Actor | null;
};

export function failure(error: unknown, requestId?: string): NextResponse<ApiFailure> {
  if (error instanceof AppError) {
    return NextResponse.json(
      { ok: false as const, error: { code: error.code, message: error.message, ...(error.fields && { fields: error.fields }) } },
      { status: error.status, headers: error.retryAfter ? { "Retry-After": String(error.retryAfter) } : undefined },
    );
  }
  logger.error("unhandled request error", { error, requestId });
  return NextResponse.json(
    { ok: false as const, error: { code: "INTERNAL", message: "Something went wrong on our side. Try again in a moment.", requestId } },
    { status: 500 },
  );
}

/** Cookies are SameSite=Lax; this rejects cross-origin writes outright as well. */
export function assertSameOrigin(req: NextRequest) {
  const origin = req.headers.get("origin");
  const site = req.headers.get("sec-fetch-site");
  const allowed = origin === new URL(appUrl()).origin || origin === req.nextUrl.origin || origin === `https://${req.headers.get("host")}`;
  if (origin ? !allowed : site !== null && site !== "same-origin") throw new AppError("FORBIDDEN", "This request came from another site.");
}

async function readJson(req: NextRequest): Promise<unknown> {
  if (Number(req.headers.get("content-length") ?? 0) > MAX_BODY) throw invalid("The request is too large.");
  const text = await req.text();
  if (text.length > MAX_BODY) throw invalid("The request is too large.");
  if (!text) return {};
  if (!req.headers.get("content-type")?.includes("application/json")) throw invalid("Send the request body as JSON.");
  try {
    return JSON.parse(text);
  } catch {
    throw invalid("The request body is not valid JSON.");
  }
}

async function withIdempotency<T>(req: NextRequest, userId: string, scope: string, body: unknown, run: () => Promise<T>): Promise<T> {
  const key = req.headers.get("idempotency-key");
  if (!key || key.length < 8 || key.length > 100) throw invalid("Send an Idempotency-Key header of 8 to 100 characters.");
  const id = { userId, scope, key };
  const requestHash = sha256(JSON.stringify(body ?? null));
  try {
    await db.idempotencyKey.create({ data: { ...id, requestHash } });
  } catch (error) {
    if (!isUniqueViolation(error)) throw error;
    const existing = await db.idempotencyKey.findUnique({ where: { userId_scope_key: id } });
    if (existing && existing.requestHash !== requestHash) throw conflict("This Idempotency-Key was already used for a different request.");
    if (existing?.response) return existing.response as T;
    throw conflict("This request is still being processed. Wait a moment and check your orders.");
  }
  try {
    const result = await run();
    await db.idempotencyKey.update({ where: { userId_scope_key: id }, data: { response: JSON.parse(JSON.stringify(result ?? null)) } });
    return result;
  } catch (error) {
    // The attempt changed nothing, so the same key may be retried.
    await db.idempotencyKey.deleteMany({ where: id });
    throw error;
  }
}

/** Every REST endpoint goes through here: origin, session, consent, rate limit, validation, errors. */
export function route<R, A extends Auth, B extends ZodType = ZodType<undefined>, Q extends ZodType = ZodType<undefined>>(
  options: Options<B, Q, A>,
  handler: (ctx: Context<B, Q, A>) => Promise<R>,
) {
  return async (req: NextRequest, segment: { params: Promise<Record<string, string>> }): Promise<NextResponse> => {
    const requestId = req.headers.get("x-vercel-id") ?? crypto.randomUUID();
    try {
      const write = req.method !== "GET";
      if (write) assertSameOrigin(req);
      const actor = await getActor();
      if (options.auth === "user" && !actor) throw new AppError("UNAUTHENTICATED", "Sign in to continue.");
      const subject = actor?.id ?? clientIp(req.headers);
      await consume(options.rate ?? (write ? { name: "write", limit: 60, windowSec: 60 } : { name: "read", limit: 240, windowSec: 60 }), subject);
      if (write && actor && !options.skipConsent && (await pendingConsents(actor.id, actor.roles)).length) {
        throw new AppError("CONSENT_REQUIRED", "Our policies changed. Review and accept them to continue.");
      }
      const parse = <S extends ZodType>(schema: S | undefined, value: unknown): z.output<S> => {
        if (!schema) return undefined as z.output<S>;
        const result = schema.safeParse(value);
        if (!result.success) throw invalid("Check the highlighted fields.", fieldErrors(result.error));
        return result.data;
      };
      const query = parse(options.query, Object.fromEntries(req.nextUrl.searchParams));
      const body = parse(options.body, options.body ? await readJson(req) : undefined);
      const params = await segment.params;
      const run = () => handler({ req, params, body, query, actor: actor as never });
      const data = options.idempotent ? await withIdempotency(req, actor!.id, options.idempotent, { params, body }, run) : await run();
      if (data instanceof NextResponse) return data;
      return NextResponse.json({ ok: true, data: data ?? null }, { status: options.status ?? 200, headers: { "Cache-Control": "no-store" } });
    } catch (error) {
      return failure(error, requestId);
    }
  };
}
