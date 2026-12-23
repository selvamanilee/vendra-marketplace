import { expect, test } from "@playwright/test";
import { E2E, session } from "./environment";
import { inbox, said } from "./helpers";

test("a complaint gets a ticket, a public reply and an internal note that stays internal", async ({ page, browser }) => {
  await page.goto("/help/complaint");
  await page.getByLabel(/name/i).first().fill("Leela Rao");
  await page.getByLabel("Email").fill("leela@example.com");
  await page.locator("select[name=category]").selectOption({ index: 1 });
  await page.getByLabel("Summary").fill("Seller stopped answering");
  await page.locator("textarea[name=description]").fill("I paid the seller in person last week and they have not answered since.");
  await page.locator("main form button[type=submit]").click();
  await expect(page.getByText(/[A-Z]{2,}-[A-Z0-9-]{4,}/).first()).toBeVisible();
  const ticket = (await page.locator("main").innerText()).match(/[A-Z]{2,}-[A-Z0-9-]{4,}/)![0];

  const staff = await (await browser.newContext({ ...session("moderator"), baseURL: E2E.APP_URL })).newPage();
  await staff.goto("/admin/complaints");
  await staff.getByRole("link", { name: ticket }).click();
  await staff.getByRole("radio", { name: /Internal note/ }).check();
  await staff.getByRole("textbox", { name: "Note" }).fill("Checked: seller has two earlier reports.");
  await staff.getByRole("button", { name: "Save note" }).click();
  await said(staff, "Note saved");
  // Saving a note returns the form to a public reply, and what it shows is what it sends.
  await expect(staff.getByRole("radio", { name: /^Reply/ })).toBeChecked();
  await staff.getByRole("textbox", { name: "Reply" }).fill("We have contacted the seller and will write again tomorrow.");
  await staff.getByRole("button", { name: "Send reply" }).click();
  await said(staff, "Reply sent");
  await inbox("leela@example.com", new RegExp(ticket));

  await page.goto("/help/track");
  await page.getByLabel(/ticket/i).fill(ticket);
  await page.getByLabel(/email/i).fill("leela@example.com");
  await page.locator("main form button[type=submit]").click();
  await said(page, "We have contacted the seller and will write again tomorrow.");
  await expect(page.getByText("two earlier reports")).toHaveCount(0);
});

test("a reported listing can be removed, and an administrator can add a category", async ({ browser }) => {
  const member = await (await browser.newContext({ ...session("asha"), baseURL: E2E.APP_URL })).newPage();
  await member.goto("/l/steel-electric-kettle-1-7-litre-demo");
  await member.getByRole("button", { name: /^Report/ }).first().click();
  const dialog = member.getByRole("dialog");
  const reason = dialog.locator("select[name=reason]");
  if (await reason.count()) await reason.selectOption({ index: 1 }); else await dialog.getByRole("radio").first().check();
  await dialog.locator("button[type=submit]").click();
  await expect(dialog).toBeHidden();

  const admin = await (await browser.newContext({ ...session("admin"), baseURL: E2E.APP_URL })).newPage();
  await admin.goto("/admin/reports");
  await admin.getByRole("link", { name: /Steel electric kettle/ }).click();
  await admin.goto("/admin/moderation?status=ACTIVE&q=kettle");
  await admin.getByRole("button", { name: /^Remove Steel/ }).click();
  await admin.getByLabel("Reason").fill("The cable is damaged and unsafe.");
  await admin.getByRole("button", { name: "Remove listing" }).click();
  await said(admin, "Listing removed");
  expect((await member.request.get("/l/steel-electric-kettle-1-7-litre-demo")).status()).toBe(404);

  await admin.goto("/admin/categories");
  await admin.getByRole("button", { name: "Add category" }).click();
  await admin.getByLabel("Name", { exact: true }).fill("Pets");
  await admin.getByLabel("Web address").fill("pet-supplies");
  await admin.getByRole("button", { name: "Add a detail" }).click();
  await admin.getByLabel("Label", { exact: true }).fill("Animal");
  await admin.getByLabel("Key", { exact: true }).fill("animal");
  await admin.getByRole("button", { name: "Save category" }).click();
  await said(admin, "Category saved");
  await expect(admin.getByRole("row", { name: /Pets.*Animal/ })).toBeVisible();
  await admin.goto("/admin/audit?action=category");
  await said(admin, "category.create");
});

test("settings save and apply", async ({ browser }) => {
  const admin = await (await browser.newContext({ ...session("admin"), baseURL: E2E.APP_URL })).newPage();
  await admin.goto("/admin/settings");
  await admin.getByLabel("Name", { exact: true }).fill("Kavita Desai");
  await admin.locator("input[name=officerEmail]").fill("grievance@example.com");
  await admin.getByRole("button", { name: "Save grievance details" }).click();
  await said(admin, "Settings saved");
  await admin.goto("/legal/grievance");
  await said(admin, /Kavita Desai/);
});
