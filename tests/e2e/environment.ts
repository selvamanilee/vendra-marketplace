/** The app under test. Provider keys are placeholders; the gateway is the local server in tests/support/gateway.ts. */
export const E2E = {
  NODE_ENV: "production", PORT: "3100", APP_URL: "http://localhost:3100", ALLOW_LOCAL_DRIVERS: "1", LOCAL_DATA_DIR: ".data/e2e",
  DATABASE_URL: process.env.E2E_DATABASE_URL ?? "postgresql://postgres@127.0.0.1:5544/vendra_e2e", DIRECT_DATABASE_URL: "",
  AUTH_SECRET: "e2e-secret-that-is-long-enough-00000000", CRON_SECRET: "e2e-cron", DEMO_PASSWORD: "marigold-lane-42",
  RAZORPAY_KEY_ID: "rzp_test_key", RAZORPAY_KEY_SECRET: "rzp_secret", RAZORPAY_WEBHOOK_SECRET: "rzp_webhook", PAYMENTS_TEST_BASE_URL: "http://127.0.0.1:4699",
};
export type Person = "asha" | "ravi" | "neha" | "farhan" | "moderator" | "admin";
export const PEOPLE: Person[] = ["asha", "ravi", "neha", "farhan", "moderator", "admin"];
export const session = (who: Person) => ({ storageState: `.data/e2e/session-${who}.json` });
