import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";
import { setModule } from "../src/admin";
import { ADMIN_STATE } from "../src/env";
import { unique } from "../src/fixtures";

test.use({ storageState: ADMIN_STATE });

test("ementa: desligada dá 404; um prato novo aparece na ementa e esgota com um clique", async ({ page }) => {
  // The module starts off on a fresh database; this is the only test that changes it.
  await setModule(page, "Ementa da Associação", false);
  const hidden = await page.goto("/associacao/ementa");
  expect(hidden?.status()).toBe(404);

  await setModule(page, "Ementa da Associação", true);

  const name = unique("Prego E2E");
  await page.goto("/admin/associacao/ementa");
  // The seed menu is listed before the modal opens.
  await expect(page.getByRole("switch", { name: /^Prego em prato:/ })).toBeVisible();
  await page.getByRole("button", { name: "Novo prato" }).click();
  const dialog = page.getByRole("dialog", { name: "Novo prato" });
  await dialog.getByLabel(/^Nome/).fill(name);
  await dialog.getByLabel(/^Categoria/).selectOption({ label: "Petiscos" });
  await dialog.getByLabel(/^Preço/).fill("4,5");
  await dialog.getByLabel(/^Descrição/).fill("Criado pelos testes E2E.");
  await dialog.getByRole("button", { name: "Guardar", exact: true }).click();
  await expect(dialog).toBeHidden();
  const toggle = page.getByRole("switch", { name: `${name}: disponível`, exact: true });
  await expect(toggle).toHaveAttribute("aria-checked", "true");

  const shown = await page.goto("/associacao/ementa");
  expect(shown?.status()).toBe(200);
  await expect(page.getByRole("heading", { level: 1, name: "Ementa" })).toBeVisible();
  const row = page.locator("li[data-menu-item]").filter({ hasText: name });
  await expect(row).toContainText("4,50 €");
  await expect(row).toContainText("Criado pelos testes E2E.");

  const results = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"]).analyze();
  const blocking = results.violations
    .filter((v) => v.impact === "serious" || v.impact === "critical")
    .map((v) => ({ id: v.id, help: v.help, targets: v.nodes.slice(0, 5).map((n) => n.target.join(" ")) }));
  expect(blocking, JSON.stringify(blocking, null, 2)).toEqual([]);

  // The paper colour is remembered on the device.
  await page.getByRole("button", { name: /^Mudar para modo/ }).click();
  const theme = await page.getByTestId("menu-sheet").getAttribute("data-theme");
  await page.reload();
  await expect(page.getByTestId("menu-sheet")).toHaveAttribute("data-theme", theme ?? "");

  await page.goto("/admin/associacao/ementa");
  await toggle.click();
  await expect(page.getByRole("switch", { name: `${name}: esgotado`, exact: true })).toHaveAttribute(
    "aria-checked",
    "false",
  );
  await expect(page.getByText(`«${name}» aparece como esgotado.`)).toBeVisible();

  await page.goto("/associacao/ementa");
  await expect(row).toContainText("Esgotado");
  await expect(row).not.toContainText("4,50 €");
});
