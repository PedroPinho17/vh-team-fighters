/** @vitest-environment jsdom */

import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { MENU_THEME_STORAGE_KEY, type PublicMenu } from "@/lib/association-menu";
import { AssociationMenuSheet } from "./association-menu-sheet";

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
    expect(screen.getByText("1,20 €")).toBeTruthy();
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

  it("jumps to a category from its tab", () => {
    renderSheet();
    fireEvent.click(screen.getByRole("link", { name: "Bebidas" }));
    expect(Element.prototype.scrollIntoView).toHaveBeenCalled();
    expect(screen.getByRole("link", { name: "Bebidas" }).getAttribute("aria-current")).toBe("true");
  });

  it("shows a friendly empty state", () => {
    renderSheet({ ...MENU, categories: [], updatedAt: null });
    expect(screen.getByText("A ementa ainda está a ser preparada.")).toBeTruthy();
    expect(screen.queryByRole("navigation", { name: "Categorias da ementa" })).toBeNull();
  });
});
