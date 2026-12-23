import { expect, test } from "@playwright/test";
import { E2E, session, type Person } from "./environment";

const pages = { buyer: ["/buyer", "/buyer/orders"], seller: ["/seller", "/seller/listings/new"], staff: ["/admin", "/admin/moderation"], admin: ["/admin/users", "/admin/payments", "/admin/settings", "/admin/audit"] };
const cases: [Person, (keyof typeof pages)[]][] = [["asha", ["buyer"]], ["farhan", ["seller"]], ["ravi", ["buyer", "seller"]], ["moderator", ["buyer", "staff"]], ["admin", ["buyer", "staff", "admin"]]];
for (const [who, allowed] of cases) test(`${who} opens only the portals of their roles`, async ({ browser }) => {
  const context = await browser.newContext({ ...session(who), baseURL: E2E.APP_URL });
  for (const [area, paths] of Object.entries(pages)) for (const path of paths) {
    const res = await context.request.get(path, { maxRedirects: 0 });
    const body = await res.text();
    const shown = res.status() === 200 && !/NEXT_REDIRECT|NEXT_HTTP_ERROR_FALLBACK/.test(body);
    expect(shown, `${who} ${path} → ${res.status()}`).toBe(allowed.includes(area as never));
  }
});

test("visitors are sent to sign in and come back afterwards", async ({ page }) => {
  await page.goto("/buyer/orders");
  await expect(page).toHaveURL(/\/login\?next=%2Fbuyer%2Forders/);
  await page.goto("/login?next=https://evil.example");
  await expect(page.locator("a[href*='evil.example']")).toHaveCount(0);
});

test("the API refuses the wrong caller", async ({ request, browser }) => {
  const own = { origin: E2E.APP_URL };
  expect((await request.get("/api/v1/me/export")).status()).toBe(401);
  const asha = (await browser.newContext({ ...session("asha"), baseURL: E2E.APP_URL })).request;
  expect((await asha.put("/api/v1/admin/settings/commerce", { data: {}, headers: own })).status()).toBeGreaterThanOrEqual(400);
  expect((await asha.post("/api/v1/admin/payments/reconcile", { headers: own })).status()).toBe(403);
  // A form on another site, using the victim's cookies.
  expect((await asha.post("/api/v1/conversations", { data: { listingId: "x", body: "hi" }, headers: { origin: "https://evil.example" } })).status()).toBe(403);
  for (const job of ["maintenance", "reconcile"]) {
    expect((await request.get(`/api/cron/${job}`)).status()).toBe(401);
    expect((await request.get(`/api/cron/${job}`, { headers: { authorization: "Bearer e2e-cron" } })).status(), job).toBe(200);
  }
});

test("password guessing is slowed down", async ({ browser }) => {
  const page = await (await browser.newContext({ baseURL: E2E.APP_URL, extraHTTPHeaders: { "x-real-ip": "203.0.113.9" } })).newPage();
  await page.goto("/login");
  await page.getByLabel("Email").fill("guess@example.com");
  for (let i = 0; i < 9; i++) {
    await page.getByLabel("Password").fill(`wrong-password-${i}`);
    const done = page.waitForResponse((r) => r.url().includes("/api/auth/callback/credentials"));
    await page.getByRole("button", { name: "Sign in" }).click();
    await done;
    await expect(page.getByRole("button", { name: "Sign in" })).toBeEnabled();
  }
  await expect(page.locator("main").getByRole("alert")).toContainText(/too many/i);
});

test("pages carry a strict content security policy", async ({ request }) => {
  const h = (await request.get("/")).headers();
  expect(h["content-security-policy"]).toMatch(/script-src 'self' 'nonce-/);
  expect(h["content-security-policy"]).not.toMatch(/script-src[^;]*unsafe-inline/);
  expect(h["x-content-type-options"]).toBe("nosniff");
});
