import { expect, test } from "@playwright/test";
import { ADMIN } from "../src/env";
import { freshTotpCode } from "../src/totp";

test.describe("login do backoffice", () => {
  test("/admin sem sessão redireciona para /admin/login", async ({ page }) => {
    await page.goto("/admin");
    await expect(page).toHaveURL(/\/admin\/login(\?|$)/);
    await expect(page.getByLabel("Email")).toBeVisible();
  });

  test("password errada mostra erro", async ({ page }) => {
    await page.goto("/admin/login");
    await page.getByLabel("Email").fill(ADMIN.email);
    await page.getByLabel(/^Palavra-passe/).fill(`${ADMIN.password}-errada`);
    await page.getByRole("button", { name: "Entrar", exact: true }).click();
    await expect(page.getByRole("alert").filter({ hasText: /\S/ }).first()).toBeVisible();
    await expect(page).toHaveURL(/\/admin\/login/);
    await expect(page.getByRole("heading", { name: "Segundo fator" })).toHaveCount(0);
  });

  test("password certa e código TOTP abrem o painel; sair volta ao login", async ({ page }) => {
    await page.goto("/admin/login");
    await page.getByLabel("Email").fill(ADMIN.email);
    await page.getByLabel(/^Palavra-passe/).fill(ADMIN.password);
    await page.getByRole("button", { name: "Entrar", exact: true }).click();

    await expect(page.getByRole("heading", { name: "Segundo fator" })).toBeVisible();
    await page.getByLabel("Código de 6 dígitos").fill(await freshTotpCode());
    await page.getByRole("button", { name: "Confirmar", exact: true }).click();

    await expect(page.getByRole("heading", { level: 1, name: "Painel" })).toBeVisible();

    await page.getByRole("button", { name: "Sair", exact: true }).click();
    await expect(page).toHaveURL(/\/admin\/login/);
    await page.goto("/admin");
    await expect(page).toHaveURL(/\/admin\/login/);
  });
});
