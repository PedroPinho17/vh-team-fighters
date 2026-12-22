import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { setModule } from "../src/admin";
import { ADMIN_STATE } from "../src/env";
import { unique } from "../src/fixtures";

test.use({ storageState: ADMIN_STATE });

async function expectAccessible(page: Page) {
  const results = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"]).analyze();
  const blocking = results.violations
    .filter((v) => v.impact === "serious" || v.impact === "critical")
    .map((v) => ({ id: v.id, help: v.help, targets: v.nodes.slice(0, 5).map((n) => n.target.join(" ")) }));
  expect(blocking, JSON.stringify(blocking, null, 2)).toEqual([]);
}

/**
 * Flips the paper and waits until the new colours have settled: the sheet fades them over
 * 200 ms, and axe reading the colours mid-fade reports contrast failures that are not real.
 */
async function switchPaper(page: Page) {
  const sheet = page.getByTestId("menu-sheet");
  const before = await sheet.getAttribute("data-theme");
  await page.getByRole("button", { name: /^Mudar para modo/ }).click();
  await expect(sheet).not.toHaveAttribute("data-theme", before ?? "");
  await page.waitForFunction(() => document.getAnimations().every((a) => a.playState !== "running"));
}

async function expectNoSidewaysScroll(page: Page) {
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(overflow).toBeLessThanOrEqual(0);
}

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

  // One category per page: the menu opens on the first one, not all of them stacked.
  const shown = await page.goto("/associacao/ementa");
  expect(shown?.status()).toBe(200);
  await expect(page.getByRole("heading", { level: 1, name: "Ementa" })).toBeVisible();
  await expect(page.getByRole("heading", { level: 2 })).toHaveText(["Pratos do dia"]);
  await expect(page.getByText("Imperial")).toHaveCount(0);
  const tabs = page.getByRole("navigation", { name: "Categorias da ementa" });
  await tabs.getByRole("link", { name: "Petiscos" }).click();
  await expect(page).toHaveURL(/\/associacao\/ementa\/petiscos$/);
  await expect(tabs.getByRole("link", { name: "Petiscos" })).toHaveAttribute("aria-current", "page");
  await expect(page.getByRole("heading", { level: 2 })).toHaveText(["Petiscos"]);
  await page.getByRole("link", { name: "Categoria seguinte: Bebidas" }).click();
  await expect(page).toHaveURL(/\/associacao\/ementa\/bebidas$/);
  await page.goBack();
  await expect(page.getByRole("heading", { level: 2 })).toHaveText(["Petiscos"]);

  const direct = await page.goto("/associacao/ementa/petiscos");
  expect(direct?.status()).toBe(200);
  await expect(page).toHaveTitle(/Petiscos · Ementa/);
  expect((await page.goto("/associacao/ementa/nao-existe"))?.status()).toBe(404);
  await page.goto("/associacao/ementa/petiscos");
  const row = page.locator("li[data-menu-item]").filter({ hasText: name });
  await expect(row).toContainText("4,50 €");
  await expect(row).toContainText("Criado pelos testes E2E.");

  // Both papers pass axe and nothing scrolls sideways, on a phone and on a desktop.
  for (const viewport of [
    { width: 390, height: 844 },
    { width: 1280, height: 800 },
  ]) {
    await page.setViewportSize(viewport);
    for (let i = 0; i < 2; i++) {
      await expectAccessible(page);
      await expectNoSidewaysScroll(page);
      await switchPaper(page);
    }
  }

  // The paper colour is remembered on the device.
  await page.getByRole("button", { name: /^Mudar para modo/ }).click();
  const theme = await page.getByTestId("menu-sheet").getAttribute("data-theme");
  await page.reload();
  await expect(page.getByTestId("menu-sheet")).toHaveAttribute("data-theme", theme ?? "");

  // The QR card prints in other sizes and cut sheets.
  await page.goto("/admin/associacao/ementa");
  await page.getByRole("button", { name: "QR Code para imprimir" }).click();
  const qr = page.getByRole("dialog", { name: "Cartão de mesa" });
  const size = qr.getByLabel("Tamanho de impressão");
  await size.selectOption("a5");
  await expect(qr.getByRole("button", { name: "Imprimir em A5: Fundo escuro" })).toBeVisible();
  await size.selectOption("a7");
  await expect(qr.getByRole("button", { name: "Imprimir em A7: Fundo escuro" })).toBeVisible();
  await size.selectOption("a4-4xa6");
  await expect(qr.getByRole("button", { name: "Imprimir folha A4 (4× A6): Fundo escuro" })).toBeVisible();
  await expect(qr.locator("[data-menu-preview=\"a4-4xa6\"]").first().locator("[data-menu-cut]")).toHaveCount(4);
  await qr.getByLabel("Destino do QR").selectOption("bebidas");
  await expect(qr.getByRole("img", { name: /\/associacao\/ementa\/bebidas$/ }).first()).toBeVisible();
  await expectNoSidewaysScroll(page);
  await qr.getByRole("button", { name: "Fechar", exact: true }).last().click();
  await expect(qr).toBeHidden();

  await toggle.click();
  await expect(page.getByRole("switch", { name: `${name}: esgotado`, exact: true })).toHaveAttribute(
    "aria-checked",
    "false",
  );
  await expect(page.getByText(`«${name}» aparece como esgotado.`)).toBeVisible();

  await page.goto("/associacao/ementa/petiscos");
  await expect(row).toContainText("Esgotado");
  await expect(row).not.toContainText("4,50 €");
});
