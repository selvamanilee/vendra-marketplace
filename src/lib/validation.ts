import type { ZodError } from "zod";
import type { FieldErrors } from "./errors";

/** First message per dotted path. */
export function fieldErrors(error: ZodError): FieldErrors {
  const out: FieldErrors = {};
  for (const issue of error.issues) out[issue.path.join(".") || "form"] ??= issue.message;
  return out;
}
