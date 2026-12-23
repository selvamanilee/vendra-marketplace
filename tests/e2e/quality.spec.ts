import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { E2E, session, type Person } from "./environment";

const views: [Person | null, string[]][] = [
  [null, ["/", "/search", "/search?q=nothingmatchesthis", "/l/yamaha-f310-acoustic-guitar-with-bag-demo", "/s/ravi-kulkarni", "/login", "/register", "/register/buyer", "/legal/terms", "/help/complaint", "/no-such-page"]],
  ["asha", ["/l/dell-latitude-7420-16-gb-512-gb-ssd-demo", "/buyer", "/buyer/orders", "/buyer/requests", "/buyer/messages", "/buyer/addresses", "/account", "/account/notifications"]],
  ["ravi", ["/seller", "/seller/listings", "/seller/listings/new", "/seller/requests", "/seller/profile", "/seller/payments"]],
  ["admin", ["/admin", "/admin/moderation", "/admin/users", "/admin/categories", "/admin/orders", "/admin/payments", "/admin/policies", "/admin/settings", "/admin/audit"]],
];
/** Splits long groups, so that workers finish at about the same time. */
const batches = views.flatMap(([who, paths]) => Array.from({ length: Math.ceil(paths.length / 4) }, (_, i) => ({ who, part: i + 1, paths: paths.slice(i * 4, i * 4 + 4) })));
async function settle(page: Page) { await page.waitForLoadState("load"); await page.waitForTimeout(400); }

for (const { who, part, paths } of batches) for (const theme of ["light", "dark"] as const) {
  test(`${who ?? "visitor"} pages ${part} are accessible and error-free in ${theme} mode`, async ({ browser }) => {
    const context = await browser.newContext({ ...(who ? session(who) : {}), baseURL: E2E.APP_URL, colorScheme: theme, reducedMotion: "reduce" });
    const page = await context.newPage();
    const errors: string[] = [];
    page.on("console", (m) => { if (m.type() === "error" && !/status of 404/.test(m.text())) errors.push(`${page.url()}: ${m.text()}`); });
    page.on("pageerror", (e) => errors.push(`${page.url()}: ${e.message}`));
    for (const path of paths) {
      await page.goto(path);
      await settle(page);
      const { violations } = await new AxeBuilder({ page: page as never }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"]).analyze();
      expect.soft(violations.map((v) => `${path} ${v.id}: ${v.nodes.slice(0, 3).map((n) => `${n.target} ${n.any[0]?.message ?? ""}`).join(" | ")}`)).toEqual([]);
    }
    expect(errors).toEqual([]);
  });
}

for (const { who, part, paths } of batches) test(`${who ?? "visitor"} pages ${part} fit phones and tablets`, async ({ browser }) => {
  const page = await (await browser.newContext({ ...(who ? session(who) : {}), baseURL: E2E.APP_URL })).newPage();
  for (const path of paths) {
    await page.goto(path);
    for (const width of [320, 390, 768]) {
      await page.setViewportSize({ width, height: 800 });
      expect.soft(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth), `${path} at ${width}px`).toBeLessThanOrEqual(0);
    }
  }
});

test("search works with the keyboard", async ({ page }) => {
  await page.goto("/search");
  const box = page.getByRole("combobox", { name: "Search listings" });
  await box.fill("guit");
  await expect(page.getByRole("option", { name: /Yamaha/ })).toBeVisible();
  await box.press("ArrowDown");
  await box.press("Enter");
  await expect(page).toHaveURL(/\/l\/yamaha/);
});

test("the app can be installed and has an offline page", async ({ browser }) => {
  const context = await browser.newContext({ baseURL: E2E.APP_URL, serviceWorkers: "allow" });
  const page = await context.newPage();
  await page.goto("/");
  const manifest = await (await page.request.get("/manifest.webmanifest")).json();
  expect(manifest).toMatchObject({ display: "standalone", start_url: expect.any(String) });
  for (const i of manifest.icons) expect((await page.request.get(i.src)).ok(), i.src).toBe(true);
  await page.evaluate(() => navigator.serviceWorker.ready.then(() => new Promise((r) => setTimeout(r, 500))));
  await page.reload();
  await context.setOffline(true);
  await page.goto("/search?q=lamp");
  await expect(page.getByRole("heading", { name: /offline/i })).toBeVisible();
});
