import { expect, test } from "@playwright/test";
import { E2E, session } from "./environment";
import { said } from "./helpers";

test("buyer and seller complete a direct sale and review each other", async ({ browser }) => {
  const open = async (who: "asha" | "neha") => (await browser.newContext({ ...session(who), baseURL: E2E.APP_URL })).newPage();
  const [buyer, seller] = [await open("asha"), await open("neha")];
  const item = "Ceramic table lamp with cream shade";
  await buyer.goto("/l/ceramic-table-lamp-with-cream-shade-demo");
  await buyer.getByRole("button", { name: "Make an offer" }).click();
  await buyer.getByLabel("Your price").fill("1300");
  await buyer.getByRole("button", { name: "Send request" }).click();
  await expect(buyer).toHaveURL(/buyer\/requests/);
  await said(buyer, item);

  await seller.goto("/seller/requests");
  await seller.getByRole("button", { name: `Accept request for ${item}` }).click();
  await seller.getByRole("button", { name: "Accept request", exact: true }).click();
  await said(seller, "Request accepted");
  await seller.goto("/seller/orders");
  await seller.getByRole("link", { name: new RegExp(item) }).click();
  await said(seller, "₹1,300");
  await seller.getByRole("button", { name: "I was paid" }).click();
  await seller.getByRole("button", { name: "Yes, I was paid" }).click();
  await said(seller, "Payment recorded");
  await seller.getByRole("button", { name: "Mark as handed over" }).click();
  await seller.getByRole("button", { name: "Save", exact: true }).click();
  await said(seller, "Buyer notified");

  await buyer.goto("/buyer/orders");
  await buyer.getByRole("link", { name: new RegExp(item) }).click();
  await buyer.getByRole("button", { name: "I have the item" }).click();
  await buyer.getByRole("button", { name: "Yes, I have it" }).click();
  await said(buyer, "Order complete");
  await buyer.locator("label", { hasText: "5" }).filter({ has: buyer.locator('input[name="rating"][value="5"]') }).click();
  await buyer.getByLabel(/How was it with/).fill("Lovely lamp and a kind seller.");
  await buyer.getByRole("button", { name: "Post review" }).click();
  await said(buyer, "Review posted");
  await buyer.goto("/s/neha-sharma");
  await said(buyer, "Lovely lamp and a kind seller.");
  // The only one has been sold, so nobody else can ask for it.
  await buyer.goto("/l/ceramic-table-lamp-with-cream-shade-demo");
  await expect(buyer.getByRole("button", { name: "Make an offer" })).toHaveCount(0);
});

test("messages reach the other person while both have the chat open", async ({ browser }) => {
  const open = async (who: "asha" | "neha") => (await browser.newContext({ ...session(who), baseURL: E2E.APP_URL })).newPage();
  const [buyer, seller] = [await open("asha"), await open("neha")];
  await Promise.all([buyer.goto("/buyer/messages"), seller.goto("/seller/messages")]);
  await buyer.getByRole("link", { name: /Three-seater/ }).click();
  await seller.getByRole("link", { name: /Three-seater/ }).click();
  await expect(seller.getByRole("log")).toBeVisible();
  await buyer.getByLabel("Write a message").fill("Can I collect it on Sunday?");
  await buyer.getByRole("button", { name: "Send" }).click();
  await expect(seller.getByText("Can I collect it on Sunday?")).toBeVisible({ timeout: 25_000 });
  await seller.getByLabel("Write a message").fill("Sunday works.");
  await seller.getByLabel("Write a message").press("Enter");
  await expect(buyer.getByText("Sunday works.")).toBeVisible({ timeout: 25_000 });
});

test("saving an item keeps it in the wishlist", async ({ browser }) => {
  const page = await (await browser.newContext({ ...session("ravi"), baseURL: E2E.APP_URL })).newPage();
  await page.goto("/search?q=rubber+plant");
  const save = page.getByRole("button", { name: "Save Rubber plant in terracotta pot" });
  const stored = page.waitForResponse((r) => r.url().includes("/wishlist/"));
  await save.click();
  await stored;
  await expect(save).toHaveAttribute("aria-pressed", "true");
  await page.goto("/buyer/wishlist");
  await said(page, "Rubber plant in terracotta pot");
});
