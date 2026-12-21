import { expect, test } from "@playwright/test";
import { setModule } from "../src/admin";
import { ADMIN_STATE } from "../src/env";
import { unique } from "../src/fixtures";

test.use({ storageState: ADMIN_STATE });

/** A date 30 days ahead (YYYY-MM-DD), so the event is listed under the upcoming ones. */
function futureDate(): string {
  return new Date(Date.now() + 30 * 86_400_000).toISOString().slice(0, 10);
}

test("associação: evento publicado aparece no site e despublicado desaparece", async ({ page }) => {
  const title = unique("Jantar E2E");
  await setModule(page, "Associação", true);

  await page.goto("/admin/associacao");
  // Wait for the list (seed posts): when it loads it resets the form, which would close a
  // modal opened before.
  const editButtons = page.getByRole("main").getByRole("button", { name: "Editar" });
  await expect(editButtons.first()).toBeVisible();
  await page.getByRole("button", { name: "Nova publicação" }).click();
  const dialog = page.getByRole("dialog", { name: "Nova publicação" });
  await dialog.getByLabel("Título").fill(title);
  await dialog.getByLabel("Data (opcional)").fill(futureDate());
  await dialog.getByLabel("Hora (etiqueta, ex. 20h)").fill("20h");
  await dialog.getByLabel("Descrição").fill("Evento criado pelos testes E2E.");
  await expect(dialog.getByRole("checkbox", { name: "Publicado no site" })).toBeChecked();
  await page.getByRole("button", { name: "Criar", exact: true }).click();
  await expect(dialog).toBeHidden();

  const row = page.getByRole("listitem").filter({ hasText: title });
  await expect(row).toBeVisible();

  await page.goto("/associacao");
  await expect(page.getByRole("main").getByText(title).first()).toBeVisible();

  await page.goto("/admin/associacao");
  await row.getByRole("button", { name: "Editar" }).click();
  const editDialog = page.getByRole("dialog", { name: "Editar publicação" });
  await editDialog.getByRole("checkbox", { name: "Publicado no site" }).uncheck();
  await page.getByRole("button", { name: "Guardar alterações", exact: true }).click();
  await expect(editDialog).toBeHidden();
  await expect(row).toContainText("rascunho");

  await page.goto("/associacao");
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  await expect(page.getByRole("main").getByText(title)).toHaveCount(0);
});
