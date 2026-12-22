/** @vitest-environment jsdom */

import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { MENU_THEME_STORAGE_KEY, type PublicMenu } from "@/lib/association-menu";
import { AssociationMenuSheet, centredTabLeft } from "./association-menu-sheet";

const MENU: PublicMenu = {
  clubName: "VH Team Fighters",
  associationLogoKey: null,
  updatedAt: new Date().toISOString(),
  categories: [
    {
      id: "c1",
      name: "Pratos do dia",
      subtitle: "Almoço e jantar, até esgotar.",
      slug: "pratos-do-dia",
      compact: false,
      items: [
        {
          id: "i1",
          name: "Bitoque da casa",
          description: "Com ovo estrelado.",
          priceCents: 1150,
          imageUrl: "https://cdn.example/bitoque.webp",
          available: true,
          featured: true,
        },
        {
          id: "i2",
          name: "Arroz de pato",
          description: null,
          priceCents: 1300,
          imageUrl: null,
          available: false,
          featured: false,
        },
      ],
    },
    {
      id: "c2",
      name: "Bebidas",
      subtitle: null,
      slug: "bebidas",
      compact: true,
      items: [
        {
          id: "i3",
          name: "Imperial",
          description: null,
          priceCents: 120,
          imageUrl: null,
          available: true,
          featured: false,
        },
      ],
    },
  ],
};

function renderSheet(menu: PublicMenu = MENU) {
  return render(
    <AssociationMenuSheet menu={menu} logoUrl="/logo.png" backHref="/associacao" backLabel="Voltar à Associação" />,
  );
}

beforeEach(() => {
  localStorage.clear();
  Element.prototype.scrollIntoView = vi.fn();
});
afterEach(cleanup);

describe("AssociationMenuSheet", () => {
  it("lists categories, prices and sold-out dishes", () => {
    renderSheet();
    expect(screen.getByRole("heading", { level: 1, name: "Ementa" })).toBeTruthy();
    const nav = screen.getByRole("navigation", { name: "Categorias da ementa" });
    expect(within(nav).getAllByRole("link").map((a) => a.textContent)).toEqual(["Pratos do dia", "Bebidas"]);
    expect(screen.getByText("11,50 €")).toBeTruthy();
    const soldOut = document.querySelector('[data-menu-item="i2"]')!;
    expect(within(soldOut as HTMLElement).getByText("Esgotado")).toBeTruthy();
    expect(soldOut.textContent).not.toContain("13,00 €");
    expect(screen.getByText(/^Atualizada hoje, às/)).toBeTruthy();
    expect(screen.getByRole("link", { name: "Voltar à Associação" }).getAttribute("href")).toBe("/associacao");
  });

  it("switches paper and remembers it on the device", () => {
    renderSheet();
    const sheet = screen.getByTestId("menu-sheet");
    expect(sheet.getAttribute("data-theme")).toBe("dark");
    fireEvent.click(screen.getByRole("button", { name: "Mudar para modo claro" }));
    expect(sheet.getAttribute("data-theme")).toBe("light");
    expect(localStorage.getItem(MENU_THEME_STORAGE_KEY)).toBe("light");
    fireEvent.click(screen.getByRole("button", { name: "Mudar para modo escuro" }));
    expect(localStorage.getItem(MENU_THEME_STORAGE_KEY)).toBe("dark");
  });

  it("puts both logos in a dark seal on light paper only", () => {
    renderSheet();
    expect(document.querySelector("[data-logo-medallion]")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Mudar para modo claro" }));
    const header = document.querySelector('[data-logo-medallion="header"]')!;
    const footer = document.querySelector('[data-logo-medallion="footer"]')!;
    for (const seal of [header, footer]) {
      expect(seal.className).toContain("rounded-full");
      expect(seal.className).toContain("bg-[#121216]");
      expect(seal.className).toContain("aspect-square");
      expect(seal.querySelector("img")?.className).toContain("object-contain");
    }
    expect(header.className).toContain("p-3");
    expect(footer.className).toContain("p-2");
    expect(within(header as HTMLElement).getByRole("img", { name: "VH Team Fighters" })).toBeTruthy();
  });

  it("starts with the saved paper", () => {
    localStorage.setItem(MENU_THEME_STORAGE_KEY, "light");
    renderSheet();
    expect(screen.getByTestId("menu-sheet").getAttribute("data-theme")).toBe("light");
  });

  it("opens the photo and closes it with Escape, giving focus back", () => {
    renderSheet();
    const trigger = screen.getByRole("button", { name: "Ver fotografia: Bitoque da casa" });
    fireEvent.click(trigger);
    const dialog = screen.getByRole("dialog", { name: "Bitoque da casa" });
    expect(document.activeElement).toBe(within(dialog).getByRole("button", { name: "Fechar fotografia" }));
    expect(document.body.style.overflow).toBe("hidden");
    fireEvent.keyDown(document, { key: "Escape" });
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(document.activeElement).toBe(trigger);
  });

  it("shows only the active category", () => {
    renderSheet();
    expect(screen.getAllByRole("heading", { level: 2 }).map((h) => h.textContent)).toEqual(["Pratos do dia"]);
    expect(screen.queryByText("Imperial")).toBeNull();
    const tab = screen.getByRole("link", { name: "Pratos do dia" });
    expect(tab.getAttribute("aria-current")).toBe("page");
    expect(tab.getAttribute("href")).toBe("/associacao/ementa/pratos-do-dia");
  });

  it("switches category from its tab and updates the address", () => {
    window.history.replaceState(null, "", "/associacao/ementa");
    renderSheet();
    const nav = screen.getByRole("navigation", { name: "Categorias da ementa" });
    fireEvent.click(within(nav).getByRole("link", { name: "Bebidas" }));
    expect(window.location.pathname).toBe("/associacao/ementa/bebidas");
    expect(screen.getByText("Imperial")).toBeTruthy();
    expect(screen.queryByText("Bitoque da casa")).toBeNull();
    expect(within(nav).getByRole("link", { name: "Bebidas" }).getAttribute("aria-current")).toBe("page");

    // Back button.
    window.history.replaceState(null, "", "/associacao/ementa/pratos-do-dia");
    fireEvent.popState(window);
    expect(screen.getByText("Bitoque da casa")).toBeTruthy();
  });

  it("turns the page with the previous / next bar", () => {
    renderSheet();
    const pager = screen.getByRole("navigation", { name: "Mudar de categoria" });
    expect(within(pager).queryByRole("link", { name: /anterior/ })).toBeNull();
    fireEvent.click(within(pager).getByRole("link", { name: "Categoria seguinte: Bebidas" }));
    expect(screen.getByText("Imperial")).toBeTruthy();
    const back = within(screen.getByRole("navigation", { name: "Mudar de categoria" })).getByRole("link", {
      name: "Categoria anterior: Pratos do dia",
    });
    expect(back.getAttribute("rel")).toBe("prev");
    fireEvent.click(back);
    expect(screen.getByText("Bitoque da casa")).toBeTruthy();
  });

  it("opens on the category from the address", () => {
    render(
      <AssociationMenuSheet
        menu={MENU}
        logoUrl="/logo.png"
        backHref="/"
        backLabel="Visitar o site do clube"
        initialCategorySlug="bebidas"
      />,
    );
    expect(screen.getByRole("heading", { level: 2, name: "Bebidas" })).toBeTruthy();
    expect(screen.queryByText("Bitoque da casa")).toBeNull();
  });

  it("has no page bar with a single category", () => {
    renderSheet({ ...MENU, categories: [MENU.categories[0]] });
    expect(screen.queryByRole("navigation", { name: "Mudar de categoria" })).toBeNull();
  });

  it("centres a dish name on its photo only when there is no description", () => {
    renderSheet();
    const withText = document.querySelector('[data-menu-item="i1"]')!;
    const without = document.querySelector('[data-menu-item="i2"]')!;
    expect(withText.className).toContain("items-start");
    expect(withText.className).not.toContain("items-center");
    expect(without.className).toContain("items-center");
  });

  it("scrolls the tab bar sideways only, centring the active tab", () => {
    const scrollTo = vi.fn();
    HTMLElement.prototype.scrollTo = scrollTo as unknown as HTMLElement["scrollTo"];
    renderSheet();
    const nav = screen.getByRole("navigation", { name: "Categorias da ementa" });
    for (const c of ["overflow-x-auto", "overflow-y-hidden", "touch-pan-x"]) expect(nav.className).toContain(c);
    for (const tab of within(nav).getAllByRole("link")) {
      expect(tab.className).toContain("shrink-0");
      expect(tab.className).toContain("whitespace-nowrap");
    }
    Object.defineProperties(nav, { clientWidth: { value: 300 }, scrollWidth: { value: 600 } });
    const tab = within(nav).getByRole("link", { name: "Bebidas" });
    Object.defineProperties(tab, { offsetLeft: { value: 400 }, clientWidth: { value: 100 } });
    fireEvent.click(tab);
    expect(scrollTo).toHaveBeenLastCalledWith({ left: 300, behavior: "smooth" });
    expect(Element.prototype.scrollIntoView).not.toHaveBeenCalled();
  });

  it("clamps the centred position to the bar", () => {
    const bar = { clientWidth: 300, scrollWidth: 600 };
    expect(centredTabLeft(bar, { offsetLeft: 20, clientWidth: 80 })).toBe(0);
    expect(centredTabLeft(bar, { offsetLeft: 250, clientWidth: 100 })).toBe(150);
    expect(centredTabLeft(bar, { offsetLeft: 560, clientWidth: 40 })).toBe(300);
    expect(centredTabLeft({ clientWidth: 300, scrollWidth: 200 }, { offsetLeft: 100, clientWidth: 50 })).toBe(0);
  });

  it("shows a friendly empty state", () => {
    renderSheet({ ...MENU, categories: [], updatedAt: null });
    expect(screen.getByText("A ementa ainda está a ser preparada.")).toBeTruthy();
    expect(screen.queryByRole("navigation", { name: "Categorias da ementa" })).toBeNull();
  });
});
