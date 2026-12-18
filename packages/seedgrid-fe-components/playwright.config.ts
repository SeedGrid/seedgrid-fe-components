import { defineConfig, devices } from "@playwright/test";

const PORT = 3245;
const all = process.env.E2E_ALL === "1";

export default defineConfig({
  testDir: "e2e",
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  reporter: [["list"], ["html", { open: "never" }]],
  use: {
    baseURL: `http://localhost:${PORT}`,
    trace: "retain-on-failure",
  },
  projects: [
    { name: "chromium", use: { ...devices["Desktop Chrome"] } },
    ...(all
      ? [
          { name: "firefox", use: { ...devices["Desktop Firefox"] } },
          { name: "webkit", use: { ...devices["Desktop Safari"] } },
        ]
      : []),
  ],
  webServer: {
    command: `pnpm --dir ../../apps/showcase exec next dev --port ${PORT}`,
    url: `http://localhost:${PORT}/components/sg-autocomplete`,
    reuseExistingServer: !process.env.CI,
    timeout: 240_000,
  },
});
