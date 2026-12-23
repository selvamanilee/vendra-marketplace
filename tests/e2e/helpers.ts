import { readdir, readFile } from "node:fs/promises";
import { expect, type Page } from "@playwright/test";
import { E2E } from "./environment";

/** Reads the newest message the app sent to an address, as the person would in their inbox. */
export async function inbox(to: string, subject: RegExp): Promise<{ action?: { url: string } }> {
  const dir = `${E2E.LOCAL_DATA_DIR}/mail`;
  let found: { action?: { url: string } } | undefined;
  await expect.poll(async () => {
    for (const f of (await readdir(dir).catch(() => [])).sort().reverse()) {
      // A file may still be being written; the next poll reads it whole.
      const mail = await readFile(`${dir}/${f}`, "utf8").then(JSON.parse).catch(() => null);
      if (mail?.to === to && subject.test(mail.subject)) return (found = mail);
    }
  }, { message: `mail to ${to}` }).toBeTruthy();
  return found!;
}
export const said = (page: Page, text: string | RegExp) => expect(page.getByText(text).first()).toBeVisible();
/** The API as the signed-in page would call it. */
export const post = (page: Page, path: string, data: unknown = {}) => page.request.post(`/api/v1${path}`, { data, headers: { origin: E2E.APP_URL } });
