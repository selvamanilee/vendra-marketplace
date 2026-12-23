import type { ApiResponse } from "./http";

export class ApiError extends Error {
  constructor(readonly code: string, message: string, readonly fields: Record<string, string> = {}) {
    super(message);
  }
}

type Options = { body?: unknown; idempotencyKey?: string; signal?: AbortSignal };

/** Typed wrapper around the REST API for browser code. */
export async function api<T = unknown>(method: "GET" | "POST" | "PUT" | "PATCH" | "DELETE", path: string, { body, idempotencyKey, signal }: Options = {}): Promise<T> {
  const isForm = body instanceof FormData;
  let res: Response;
  try {
    res = await fetch(`/api/v1${path}`, {
      method, signal, credentials: "same-origin", body: body === undefined ? undefined : isForm ? body : JSON.stringify(body),
      headers: { ...(body !== undefined && !isForm && { "Content-Type": "application/json" }), ...(idempotencyKey && { "Idempotency-Key": idempotencyKey }) },
    });
  } catch (error) {
    if ((error as Error).name === "AbortError") throw error;
    throw new ApiError("OFFLINE", "You seem to be offline. Check your connection and try again.");
  }
  const json = (await res.json().catch(() => null)) as ApiResponse<T> | null;
  if (json?.ok) return json.data;
  const error = json?.error ?? { code: "INTERNAL", message: res.status === 413 ? "This file is too large to upload." : "Something went wrong on our side. Try again in a moment." };
  if (method !== "GET") {
    const next = encodeURIComponent(location.pathname + location.search);
    if (error.code === "UNAUTHENTICATED") location.assign(`/login?next=${next}`);
    if (error.code === "CONSENT_REQUIRED") location.assign(`/consent?next=${next}`);
  }
  throw new ApiError(error.code, error.message, "fields" in error ? error.fields : undefined);
}
