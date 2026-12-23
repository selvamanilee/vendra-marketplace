import { expect, test } from "@playwright/test";
import { E2E, session } from "./environment";
import { post, said } from "./helpers";

test("new terms must be accepted before anyone carries on", async ({ browser }) => {
  const admin = await (await browser.newContext({ ...session("admin"), baseURL: E2E.APP_URL })).newPage();
  await admin.goto("/admin/policies");
  await admin.getByLabel("Policy", { exact: true }).selectOption({ label: "Terms of use" });
  await admin.getByLabel("Title").fill("Terms of use");
  await admin.getByLabel("Text", { exact: true }).fill("## New terms\n\nThis is version two of the terms, written for this test and long enough to be saved.");
  await admin.getByLabel(/What changed/).fill("Clearer wording on meetups.");
  await admin.getByLabel(/Members must accept/).check();
  await admin.getByRole("button", { name: "Save draft" }).click();
  await expect(admin).toHaveURL(/admin\/policies\/.+/);
  await admin.getByRole("button", { name: "Publish" }).click();
  await admin.getByRole("dialog").getByRole("button", { name: "Publish" }).click();
  await said(admin, "Policy published");

  const member = await (await browser.newContext({ ...session("asha"), baseURL: E2E.APP_URL })).newPage();
  const blocked = await post(member, "/conversations", { listingId: "x", body: "hi" });
  expect((await blocked.json()).error.code).toBe("CONSENT_REQUIRED");
  await member.goto("/buyer/orders");
  await expect(member).toHaveURL(/\/consent/);
  await said(member, /Clearer wording on meetups/);
  await member.getByRole("checkbox").check();
  await member.getByRole("button", { name: "Accept and continue" }).click();
  await expect(member).toHaveURL(/\/buyer\/orders/);
});
