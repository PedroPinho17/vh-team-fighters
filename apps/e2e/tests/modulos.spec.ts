import { expect, test } from "@playwright/test";
import { setModule } from "../src/admin";
import { ADMIN_STATE, WEB_URL } from "../src/env";
import { unique } from "../src/fixtures";

test.use({ storageState: ADMIN_STATE });

test("patrocinadores: desligado dá 404; ligado e com um patrocinador mostra-o", async ({ page }) => {
  // The module starts off on a fresh database; this is the only test that changes it.
  await setModule(page, "Patrocinadores", false);
  const hidden = await page.goto("/patrocinadores");
  expect(hidden?.status()).toBe(404);

  await setModule(page, "Patrocinadores", true);

  // Created through the admin API: the form requires a logo upload, which needs the real
  // storage keys. The logo is the club logo the site already serves.
  const name = unique("Patrocinador E2E");
  const created = await page.request.post("/api/admin/sponsors", {
    headers: { Origin: WEB_URL },
    data: { name, logoUrl: "/logo.png", tier: "OURO", order: 0, active: true },
  });
  expect(created.ok(), await created.text()).toBeTruthy();

  // Saving it in the backoffice publishes the change to the public site.
  await page.goto("/admin/patrocinadores");
  const row = page.getByRole("listitem").filter({ hasText: name });
  await row.getByRole("button", { name: "Editar" }).click();
  const dialog = page.getByRole("dialog", { name: /patrocinador/i });
  await dialog.getByLabel("Ordem").fill("1");
  await page.getByRole("button", { name: "Guardar alterações", exact: true }).click();
  await expect(dialog).toBeHidden();

  const shown = await page.goto("/patrocinadores");
  expect(shown?.status()).toBe(200);
  // With only a few sponsors the page shows the logos alone; the logo is named after the sponsor.
  await expect(page.getByRole("main").getByRole("img", { name, exact: true })).toBeVisible();
});
