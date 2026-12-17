import { defineConfig, devices } from "@playwright/test"
import { DEMO_ORIGIN } from "./screenshots/demo.ts"

/**
 * Captures the screenshots of the demo that the landing page shows: see
 * `screenshots/scenes.spec.ts`. It is not a test suite, and the root
 * `pnpm test` does not run it.
 */
export default defineConfig({
  testDir: "./screenshots",
  forbidOnly: !!process.env.CI,
  fullyParallel: true,
  reporter: [[process.env.CI ? "github" : "list"], ["html", { open: "never" }]],
  use: {
    ...devices["Desktop Chrome"],
    baseURL: DEMO_ORIGIN,
    locale: "en-US",
    timezoneId: "UTC",
    trace: "retain-on-failure",
  },
  /**
   * The production build: the development server adds react-scan's overlay
   * to the demo.
   */
  webServer: {
    command: `pnpm exec vite build && pnpm exec vite preview --port ${new URL(DEMO_ORIGIN).port} --strictPort`,
    url: DEMO_ORIGIN,
  },
})
