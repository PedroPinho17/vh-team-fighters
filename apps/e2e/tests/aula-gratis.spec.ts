import { expect, test } from "@playwright/test";
import { ADMIN_STATE, ENROLLMENT_NOTIFY_TO } from "../src/env";
import { unique } from "../src/fixtures";
import { waitForEmail } from "../src/mailpit";

test("aula grátis: pedido enviado, email no Mailpit e pedido no backoffice", async ({ page, browser }) => {
  const name = unique("Visitante E2E");
  const email = `visitante.${name.split(" ").at(-1)}@exemplo.pt`.toLowerCase();

  await page.goto("/contactos");

  await page.getByRole("textbox", { name: /^Nome/ }).fill(name);
  await page.getByRole("textbox", { name: /^Telefone/ }).fill("912345678");
  await page.getByRole("textbox", { name: /^Email/ }).fill(email);
  await page.getByRole("textbox", { name: /^Mensagem/ }).fill("Quero experimentar uma aula de boxe.");
  await page.getByRole("checkbox", { name: /política de privacidade/ }).check();
  await page.getByRole("button", { name: "Enviar inscrição" }).click();

  await expect(page.getByText("Inscrição enviada. Entramos em contacto em breve.")).toBeVisible();

  // The club inbox receives the request (sent by the API queue through SMTP to Mailpit).
  const message = await waitForEmail(name);
  expect(message.To.map((to) => to.Address)).toContain(ENROLLMENT_NOTIFY_TO);
  expect(message.Text).toContain(email);

  // The admin sees it in «Pedidos de inscrição».
  const admin = await browser.newContext({ storageState: ADMIN_STATE });
  try {
    const adminPage = await admin.newPage();
    await adminPage.goto("/admin/enrollments");
    await expect(adminPage.getByRole("heading", { level: 1, name: "Pedidos de inscrição" })).toBeVisible();
    // Table on the desktop, cards on the phone: whichever is shown has the request.
    await expect(adminPage.getByRole("main").getByText(name).filter({ visible: true }).first()).toBeVisible();
  } finally {
    await admin.close();
  }
});
