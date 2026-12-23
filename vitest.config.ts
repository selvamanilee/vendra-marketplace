import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

const alias = { "@": fileURLToPath(new URL("./src", import.meta.url)), "server-only": fileURLToPath(new URL("./tests/support/empty.ts", import.meta.url)) };
const env = {
  DATABASE_URL: process.env.TEST_DATABASE_URL ?? "postgresql://postgres@127.0.0.1:5544/vendra_test",
  AUTH_SECRET: "test-secret-that-is-long-enough-000000", CRON_SECRET: "test-cron", APP_URL: "http://localhost:3000",
  RAZORPAY_KEY_ID: "rzp_test_key", RAZORPAY_KEY_SECRET: "rzp_secret", RAZORPAY_WEBHOOK_SECRET: "rzp_webhook",
  CASHFREE_APP_ID: "cf_app", CASHFREE_SECRET_KEY: "cf_secret",
};

export default defineConfig({
  test: {
    projects: [
      { resolve: { alias }, test: { name: "unit", include: ["tests/unit/**/*.test.ts"], env } },
      // Files run in parallel; tests/support/isolate.ts gives each worker its own database.
      { resolve: { alias }, test: { name: "integration", include: ["tests/integration/**/*.test.ts"], env, maxWorkers: 3, setupFiles: "tests/support/isolate.ts", globalSetup: "tests/support/global-setup.ts", testTimeout: 20_000 } },
    ],
  },
});
