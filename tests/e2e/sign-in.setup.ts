import { expect, test as setup } from "@playwright/test";
import { E2E, PEOPLE, session } from "./environment";
for (const who of PEOPLE) setup(`sign in as ${who}`, async ({ page }) => {
  await page.goto("/login");
  await page.getByLabel("Email").fill(`${who}@demo.test`);
  await page.getByLabel("Password").fill(E2E.DEMO_PASSWORD);
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page).not.toHaveURL(/login/);
  await page.context().storageState({ path: session(who).storageState });
});
