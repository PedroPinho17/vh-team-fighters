import { mkdirSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { defineConfig, devices } from "@playwright/test";
import { API_URL, ROOT, WEB_PORT, WEB_URL, appEnv } from "./src/env";

const isCI = !!process.env.CI;
/** E2E_SKIP_BUILD=1 reuses the last production build (faster local reruns). */
const build = (pkg: string) => (process.env.E2E_SKIP_BUILD === "1" ? "" : `pnpm --filter ${pkg} build && `);
/** Server output goes to files in server-logs/ (kept as a CI artifact when a run fails). */
const LOG_DIR = resolve(dirname(fileURLToPath(import.meta.url)), "server-logs");
mkdirSync(LOG_DIR, { recursive: true });
const toLog = (command: string, name: string) => `(${command}) > "${resolve(LOG_DIR, name)}" 2>&1`;

export default defineConfig({
  testDir: "./tests",
  outputDir: "test-results",
  globalSetup: "./src/global-setup.ts",
  fullyParallel: true,
  forbidOnly: isCI,
  // No retries: a test that only passes on a second try is a flaky test to fix.
  retries: 0,
  // On Windows, a network filter (antivirus, firewall or VPN) can hold the servers for ~10 s
  // inside a socket call, more often with several browsers at once. So locally there is one
  // worker, and the timeouts are long enough for one such pause. The Linux CI needs neither.
  workers: isCI ? 2 : 1,
  timeout: isCI ? 45_000 : 90_000,
  expect: { timeout: isCI ? 10_000 : 25_000 },
  reporter: [["list"], ["html", { open: "never", outputFolder: "playwright-report" }]],
  use: {
    baseURL: WEB_URL,
    locale: "pt-PT",
    timezoneId: "Europe/Lisbon",
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
    // The production build registers a service worker; it must never answer for the server.
    serviceWorkers: "block",
  },
  projects: [
    {
      // Starts the production servers once and signs the test admin in (API + TOTP).
      name: "setup",
      testMatch: /auth\.setup\.ts/,
      webServer: [
        {
          command: toLog(`${build("@vh/api")}node apps/api/dist/main.js`, "api.log"),
          cwd: ROOT,
          url: `${API_URL}/api/health`,
          env: appEnv(),
          timeout: 600_000,
          reuseExistingServer: false,
        },
        {
          command: toLog(`${build("web")}pnpm --filter web exec next start -H 127.0.0.1 -p ${WEB_PORT}`, "web.log"),
          cwd: ROOT,
          url: `${WEB_URL}/admin/login`,
          env: appEnv(),
          timeout: 600_000,
          reuseExistingServer: false,
        },
      ],
    },
    {
      name: "desktop",
      dependencies: ["setup"],
      use: { ...devices["Desktop Chrome"], viewport: { width: 1280, height: 800 } },
    },
    {
      // Only the visitor and free class flows run on the phone.
      name: "mobile",
      dependencies: ["setup"],
      testMatch: /(visitante|aula-gratis)\.spec\.ts/,
      use: { ...devices["iPhone 13"], browserName: "chromium" },
    },
  ],
});
