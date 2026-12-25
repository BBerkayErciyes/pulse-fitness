import { defineConfig, devices } from "@playwright/test";

// Same settings as the demo: local Supabase, fake Stripe, a production build.
process.loadEnvFile(".env.demo");

export default defineConfig({
  testDir: "tests/e2e",
  // Every test brings its own accounts, so files can run side by side.
  workers: process.env.CI ? 2 : 3,
  retries: process.env.CI ? 1 : 0,
  timeout: 40_000,
  expect: { timeout: 10_000 },
  reporter: process.env.CI ? [["list"], ["html", { open: "never" }]] : "list",
  use: { baseURL: process.env.APP_URL, locale: "en-GB", trace: "retain-on-failure", actionTimeout: 10_000, navigationTimeout: 15_000 },
  projects: [
    { name: "desktop", use: { ...devices["Desktop Chrome"] } },
    // The member flows happen on a phone.
    { name: "mobile", use: { ...devices["Pixel 7"] }, testMatch: /member\.spec/ },
  ],
  webServer: {
    command: "npm run demo -- --production",
    url: `${process.env.APP_URL}/login`,
    timeout: 90_000,
    reuseExistingServer: !process.env.CI,
  },
});
