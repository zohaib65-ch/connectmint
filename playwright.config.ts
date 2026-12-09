import { defineConfig, devices } from "@playwright/test";

// Runs against PLAYWRIGHT_BASE_URL when set (staging); otherwise starts the app locally in mock mode.
// Acceptance tests (@acceptance) run at 390 and 1280; smoke tests run at every width in docs/tech-rules.md.
// Own port so a developer's dev server on 3000 is never reused by accident.
const port = Number(process.env.E2E_PORT ?? 3200);
const baseURL = process.env.PLAYWRIGHT_BASE_URL ?? `http://localhost:${port}`;

const widths = [360, 390, 768, 1024, 1280, 1440] as const;

export default defineConfig({
  testDir: "./tests",
  testIgnore: ["**/*.test.ts"],
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 2 : 0,
  reporter: process.env.CI ? [["github"], ["html", { open: "never" }]] : "list",
  use: {
    baseURL,
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
    timezoneId: "Asia/Dubai",
    locale: "en-GB",
  },
  projects: widths.map((width) => ({
    name: `w${width}`,
    grepInvert: width === 390 || width === 1280 ? undefined : /@acceptance/,
    use: {
      ...(width < 768 ? devices["Pixel 7"] : devices["Desktop Chrome"]),
      viewport: { width, height: width < 768 ? 844 : 900 },
    },
  })),
  webServer: process.env.PLAYWRIGHT_BASE_URL
    ? undefined
    : {
        // Production build: closer to staging, and not blocked by a dev server already running in this folder.
        command: `npx next build && npx next start -p ${port}`,
        url: baseURL,
        reuseExistingServer: false,
        env: { NEXT_PUBLIC_API_MODE: "mock", NEXT_DIST_DIR: ".next-e2e" },
        timeout: 300_000,
      },
});
