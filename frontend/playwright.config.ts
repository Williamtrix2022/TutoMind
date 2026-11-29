import { defineConfig, devices } from "@playwright/test";

/**
 * End-to-end tests against the REAL backend (no mocks), with an EMPTY database: the tests create
 * every account, subject and document themselves. Before running them: database + migrations
 * (no seed) + `uvicorn` on port 8000 with `TEACHER_INVITE_CODE` equal to `E2E_TEACHER_INVITE_CODE`
 * and no `GEMINI_API_KEY` (deterministic offline tutor). Playwright starts the frontend if it is
 * not running; it must be built with `NEXT_PUBLIC_API_URL=http://localhost:8000` and mocks off.
 *
 * `E2E_CHROME_PATH` points to a Chromium binary when the one Playwright expects is not installed.
 */
const baseURL = process.env.E2E_BASE_URL ?? "http://localhost:3000";
const executablePath = process.env.E2E_CHROME_PATH || undefined;

export default defineConfig({
  testDir: "./e2e",
  fullyParallel: false,
  workers: 1,
  timeout: 60_000,
  expect: { timeout: 10_000 },
  reporter: [["list"]],
  use: { baseURL, locale: "es-CO", trace: "retain-on-failure", launchOptions: { executablePath } },
  projects: [
    { name: "escritorio", use: { ...devices["Desktop Chrome"], viewport: { width: 1280, height: 800 } } },
    { name: "movil", use: { ...devices["Pixel 7"] } },
  ],
  webServer: process.env.E2E_BASE_URL
    ? undefined
    : { command: "npm run dev", url: baseURL, reuseExistingServer: true, timeout: 120_000 },
});
