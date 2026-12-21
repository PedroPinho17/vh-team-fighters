import { resolve } from "node:path";
import { devices, expect, test, type Browser, type BrowserContextOptions } from "@playwright/test";
import { setModule } from "../src/admin";
import { ADMIN_STATE, ROOT } from "../src/env";

const OUT = resolve(ROOT, "docs/screenshots");
const DESKTOP: BrowserContextOptions = { viewport: { width: 1280, height: 800 } };
const { defaultBrowserType: _browser, ...MOBILE } = devices["iPhone 13"];

/** Opens the page, waits until it is finished and saves what fits on the screen. */
async function shoot(browser: Browser, options: BrowserContextOptions, path: string, name: string) {
  const context = await browser.newContext({ ...options, reducedMotion: "reduce" });
  const page = await context.newPage();
  await page.goto(path, { waitUntil: "networkidle" });
  await expect(page.getByRole("heading", { level: 1 }).first()).toBeVisible();
  await expect(page.locator("[aria-busy=true]")).toHaveCount(0);
  await page.evaluate(() => document.fonts.ready);
  await page.screenshot({ path: resolve(OUT, `${name}.png`), animations: "disabled" });
  await context.close();
}

test("capturas para o README", async ({ browser }) => {
  test.setTimeout(240_000);
  // Off by default on a new database; the page only exists with it on.
  const admin = await browser.newContext({ storageState: ADMIN_STATE });
  await setModule(await admin.newPage(), "Associação", true);
  await admin.close();

  await shoot(browser, DESKTOP, "/", "home-desktop");
  await shoot(browser, DESKTOP, "/horarios", "horarios-desktop");
  await shoot(browser, DESKTOP, "/associacao", "associacao-desktop");
  await shoot(browser, DESKTOP, "/historia", "historia-desktop");
  await shoot(browser, { ...DESKTOP, storageState: ADMIN_STATE }, "/admin", "admin-painel-desktop");
  await shoot(browser, MOBILE, "/", "home-mobile");
  await shoot(browser, MOBILE, "/horarios", "horarios-mobile");
});
