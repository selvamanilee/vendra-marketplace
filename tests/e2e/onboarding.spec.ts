import sharp from "sharp";
import { expect, test } from "@playwright/test";
import { E2E, session } from "./environment";
import { inbox, said } from "./helpers";

test("a new person signs up, confirms their address, starts selling and gets a listing approved", async ({ page, browser }) => {
  await page.goto("/register/buyer");
  await page.getByRole("button", { name: "Create account" }).click();
  await expect(page.getByLabel("Full name")).toBeFocused();
  await expect(page.getByLabel("Email", { exact: true })).toHaveAttribute("aria-invalid", "true");
  await page.getByLabel("Full name").fill("Tara Nair");
  await page.getByLabel("Email", { exact: true }).fill("tara@example.com");
  await page.getByLabel("Password").fill("river-stone-lamp-9");
  await page.getByLabel(/I am 18 or older/).check();
  await page.getByRole("button", { name: "Create account" }).click();
  await said(page, "Check your inbox");

  await page.goto((await inbox("tara@example.com", /confirm/i)).action!.url);
  await page.getByRole("button", { name: /confirm/i }).click();
  await said(page, /confirmed/i);
  await page.goto("/login?next=/register/seller");
  await page.getByLabel("Email").fill("tara@example.com");
  await page.getByLabel("Password").fill("river-stone-lamp-9");
  await page.getByRole("button", { name: "Sign in" }).click();

  await expect(page).toHaveURL(/register\/seller/);
  await page.getByLabel("City").selectOption("Kochi");
  await page.getByLabel(/seller agreement/).check();
  await page.getByRole("button", { name: "Start selling" }).click();
  await expect(page).toHaveURL(`${E2E.APP_URL}/seller`);

  await page.goto("/seller/listings/new");
  const photo = await sharp({ create: { width: 2400, height: 1800, channels: 3, background: "#c96" } }).jpeg().toBuffer();
  await page.getByLabel("Choose photos or a video").setInputFiles([{ name: "a.jpg", mimeType: "image/jpeg", buffer: photo }, { name: "b.jpg", mimeType: "image/jpeg", buffer: photo }]);
  await expect(page.getByRole("img", { name: "Photo 2" })).toBeVisible();
  await page.getByLabel("Title").fill("Brass oil lamp from Kerala");
  await page.getByLabel("Category").selectOption({ label: "Decor and lighting" });
  await page.getByRole("radio", { name: /^Good/ }).check();
  await page.getByLabel("Description").fill("Heavy brass lamp, 40 cm tall. Polished last month and ready to use.");
  await page.getByRole("spinbutton", { name: "Price" }).fill("2350");
  await page.getByRole("button", { name: "Publish listing" }).click();
  await said(page, /Sent for review/);
  await said(page, "In review");

  const staff = await (await browser.newContext({ ...session("moderator"), baseURL: E2E.APP_URL })).newPage();
  await staff.goto("/admin/moderation");
  await staff.getByRole("button", { name: "Approve Brass oil lamp from Kerala" }).click();
  await said(staff, "Listing approved");
  await staff.context().close();

  await page.goto("/search?q=brass+lamp");
  await page.getByRole("link", { name: /Brass oil lamp/ }).first().click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Brass oil lamp from Kerala");
  await said(page, "₹2,350");
});

test("a forgotten password can be replaced, once", async ({ page }) => {
  await page.goto("/register/buyer");
  await page.getByLabel("Full name").fill("Omar Sheikh");
  await page.getByLabel("Email", { exact: true }).fill("omar@example.com");
  await page.getByLabel("Password").fill("river-stone-lamp-9");
  await page.getByLabel(/I am 18 or older/).check();
  await page.getByRole("button", { name: "Create account" }).click();
  await said(page, "Check your inbox");
  await page.goto("/forgot-password");
  await page.getByLabel("Email").fill("omar@example.com");
  await page.getByRole("button", { name: /send/i }).click();
  await said(page, /a link is on its way/);
  const { url } = (await inbox("omar@example.com", /password/i)).action!;
  for (const attempt of [1, 2]) {
    await page.goto(url);
    await page.getByLabel(/New password/).first().fill("a-brand-new-secret-7");
    await page.locator("main form button[type=submit]").click();
    if (attempt === 1) await expect(page.getByText(/no longer works|expired|already/i)).toHaveCount(0);
    else await said(page, /no longer|expired|already|new link/i);
    if (attempt === 1) await page.waitForTimeout(800);
  }
  await page.goto("/login");
  await page.getByLabel("Email").fill("omar@example.com");
  await page.getByLabel("Password").fill("a-brand-new-secret-7");
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page).not.toHaveURL(/login/);
});
