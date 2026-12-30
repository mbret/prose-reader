import { defineConfig } from "@playwright/test"
import baseConfig from "./playwright.config"

const DESKTOP_PROJECTS_OVER_HTTP = ["chromium", "firefox", "webkit"]

/**
 * The W3C EPUB tests, in `epubConformance`. They have their own configuration
 * because they need the books of the W3C, which the global setup downloads.
 */
export default defineConfig({
  ...baseConfig,
  testDir: "./epubConformance",
  globalSetup: "./epubConformance/globalSetup.ts",
  use: { ...baseConfig.use, screenshot: "only-on-failure" },
  projects: baseConfig.projects?.filter(
    ({ name }) => name && DESKTOP_PROJECTS_OVER_HTTP.includes(name),
  ),
})
