import "server-only";
import { after } from "next/server";
import { logger } from "./logger";

/** Runs work after the response is sent. Outside a request (cron, scripts, tests) it runs inline. */
export async function background(name: string, work: () => Promise<unknown>): Promise<void> {
  const guarded = async () => {
    try {
      await work();
    } catch (error) {
      logger.error("background task failed", { task: name, error });
    }
  };
  try {
    after(guarded);
  } catch {
    await guarded();
  }
}
