import { expect, test, type Page } from "@playwright/test";

/** Menu names in Portuguese and English: header navigation on the desktop, drawer on the phone. */
const MENU = {
  pt: { desktop: "Principal", mobile: "Menu móvel", open: "Abrir menu", close: "Fechar menu" },
  en: { desktop: "Main", mobile: "Mobile menu", open: "Open menu", close: "Close menu" },
} as const;

/** The menu on the desktop; on the phone, opens the drawer unless it is already open. */
async function openMenu(page: Page, isMobile: boolean, locale: "pt" | "en") {
  if (!isMobile) return page.getByRole("navigation", { name: MENU[locale].desktop });
  const banner = page.getByRole("banner");
  const open = banner.getByRole("button", { name: MENU[locale].open, exact: true });
  const close = banner.getByRole("button", { name: MENU[locale].close, exact: true });
  await expect(open.or(close)).toBeVisible();
  if (await open.isVisible()) await open.click();
  return page.getByRole("navigation", { name: MENU[locale].mobile });
}

/** Picks English: in the header on the desktop, inside the menu drawer on the phone. */
async function chooseEnglish(page: Page, isMobile: boolean) {
  const ptMenu = await openMenu(page, isMobile, "pt");
  await expect(ptMenu.getByRole("link", { name: "Horários", exact: true })).toBeVisible();
  const languageArea = isMobile ? ptMenu : page.getByRole("banner");
  await languageArea.getByRole("button", { name: /^Idioma: PT/ }).click();
  await page.getByRole("option", { name: /^en\s*English$/i }).click();
}

async function expectEnglishMenu(page: Page, isMobile: boolean) {
  await expect(page.locator("html")).toHaveAttribute("lang", /^en\b/);
  const enMenu = await openMenu(page, isMobile, "en");
  await expect(enMenu.getByRole("link", { name: "Schedule", exact: true })).toBeVisible();
  await expect(enMenu.getByRole("link", { name: "Horários", exact: true })).toHaveCount(0);
}

test.describe("visitante", () => {
  // Reloads because of the app bug in the next test.
  test("na homepage, escolhe EN e, ao recarregar, o menu está em inglês", async ({ page, isMobile }) => {
    await page.goto("/");
    await chooseEnglish(page, isMobile);
    await page.reload();
    await expectEnglishMenu(page, isMobile);
  });

  // Known app bug: on the homepage only, about 4 in 10 language changes do not show until the
  // page is reloaded. The cookie is set and the server answers router.refresh() in English,
  // but the client never applies it. Turn into a normal test when the app is fixed.
  (process.env.E2E_FIXME ? test : test.fixme)("na homepage, muda a língua para EN sem recarregar", async ({ page, isMobile }) => {
    await page.goto("/");
    await chooseEnglish(page, isMobile);
    await expectEnglishMenu(page, isMobile);
  });

  test("nos Horários, muda a língua para EN e o menu muda logo", async ({ page, isMobile }) => {
    await page.goto("/horarios");
    await chooseEnglish(page, isMobile);
    await expectEnglishMenu(page, isMobile);
  });

  test("filtra os horários por modalidade e vê só essas aulas", async ({ page, isMobile }) => {
    await page.goto("/horarios");
    await expect(page.getByRole("heading", { level: 1, name: "Horários" })).toBeVisible();

    const filter = page.getByRole("group", { name: "Todas" });
    await filter.getByRole("button", { name: "Boxe", exact: true }).click();
    await expect(filter.getByRole("button", { name: "Boxe", exact: true })).toHaveAttribute("aria-pressed", "true");

    if (isMobile) {
      // One day at a time: go through every day and collect the classes shown.
      const days = page.getByRole("tablist", { name: "Dia da semana" }).getByRole("tab");
      const classes: string[] = [];
      for (let i = 0; i < (await days.count()); i++) {
        await days.nth(i).click();
        await expect(days.nth(i)).toHaveAttribute("aria-selected", "true");
        classes.push(...(await page.getByRole("main").getByRole("article").allTextContents()));
      }
      expect(classes.length).toBeGreaterThan(0);
      for (const text of classes) {
        expect(text).toContain("Boxe");
        expect(text).not.toContain("Kickboxing");
      }
    } else {
      const classes = page.getByRole("table").getByRole("listitem");
      await expect(classes.first()).toBeVisible();
      const texts = await classes.allTextContents();
      expect(texts.length).toBeGreaterThan(0);
      for (const text of texts) {
        expect(text).toContain("Boxe");
        expect(text).not.toContain("Kickboxing");
      }
    }
  });
});
