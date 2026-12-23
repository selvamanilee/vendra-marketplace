import { defineConfig, devices } from "@playwright/test";
import { E2E } from "./tests/e2e/environment";

/** Runs the production build against its own database. Build first: npm run build && npm run test:e2e */
export default defineConfig({
  testDir: "tests/e2e",
  outputDir: "test-results",
  workers: 3,
  forbidOnly: !!process.env.CI,
  retries: 0,
  timeout: 45_000,
  expect: { timeout: 10_000 },
  reporter: process.env.CI ? [["github"], ["html", { open: "never" }]] : "line",
  use: { baseURL: E2E.APP_URL, trace: process.env.CI ? "retain-on-failure" : "off", screenshot: "only-on-failure", serviceWorkers: "block" },
  webServer: { command: "npx tsx --conditions=react-server tests/e2e/prepare.ts && npx next start -p 3100", url: `${E2E.APP_URL}/api/health`, env: { ...process.env, ...E2E } as Record<string, string>, timeout: 60_000, reuseExistingServer: false, stdout: "ignore", stderr: "pipe" },
  projects: [
    { name: "sign-in", testMatch: "sign-in.setup.ts" },
    { name: "main", testMatch: "*.spec.ts", testIgnore: ["policies.spec.ts"], fullyParallel: true, use: devices["Desktop Chrome"], dependencies: ["sign-in"] },
    // Publishing terms interrupts every signed-in person, so this runs alone at the end.
    { name: "policies", testMatch: "policies.spec.ts", use: devices["Desktop Chrome"], dependencies: ["main"] },
  ],
});
