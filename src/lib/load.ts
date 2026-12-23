import "server-only";
import { notFound } from "next/navigation";
import { AppError } from "./errors";

/** For pages: a missing or forbidden record becomes the 404 page, so its existence is not revealed. */
export async function load<T>(work: Promise<T>): Promise<T> {
  try {
    return await work;
  } catch (error) {
    if (error instanceof AppError && (error.code === "NOT_FOUND" || error.code === "FORBIDDEN")) notFound();
    throw error;
  }
}

export type SearchParams = Promise<Record<string, string | string[] | undefined>>;
/** First value of each parameter. */
export async function first(params: SearchParams): Promise<Record<string, string | undefined>> {
  return Object.fromEntries(Object.entries(await params).map(([k, v]) => [k, Array.isArray(v) ? v[0] : v]));
}
export const oneOf = <T extends string>(value: string | undefined, options: Record<string, T>): T | undefined => (value && Object.hasOwn(options, value) ? options[value] : undefined);
