import { expect, type Page } from "@playwright/test";

/**
 * Switches a module on or off in /admin/modulos (the page also publishes the site, so the
 * public pages show the change right away). Does nothing when it is already in that state.
 */
export async function setModule(page: Page, title: string, enabled: boolean) {
  await page.goto("/admin/modulos");
  const on = page.getByRole("switch", { name: `Desativar ${title}`, exact: true });
  const off = page.getByRole("switch", { name: `Ativar ${title}`, exact: true });
  await expect(on.or(off)).toBeVisible();
  if ((await on.isVisible()) === enabled) return;

  await (enabled ? off : on).click();
  await expect(enabled ? on : off).toHaveAttribute("aria-checked", String(enabled));
  await expect(page.getByText(enabled ? /^Módulo ativado/ : /^Módulo desativado/)).toBeVisible();
}
