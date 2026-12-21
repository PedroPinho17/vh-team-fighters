import { defineConfig, devices } from "@playwright/test";
import base from "./playwright.config";

/** `pnpm screenshots`: same servers and seed as the E2E tests, saves docs/screenshots/*.png. */
export default defineConfig({
  ...base,
  testDir: ".",
  fullyParallel: false,
  workers: 1,
  reporter: "list",
  use: { ...base.use, trace: "off", screenshot: "off" },
  projects: [
    ...(base.projects ?? []).filter((p) => p.name === "setup"),
    {
      name: "screenshots",
      dependencies: ["setup"],
      testMatch: /screenshots[\\/].*\.shots\.ts/,
      use: { ...devices["Desktop Chrome"] },
    },
  ],
});
