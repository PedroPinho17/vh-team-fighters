// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { AdminMenu } from "@/lib/association-menu";

const adminFetch = vi.hoisted(() => vi.fn());
const publicGet = vi.hoisted(() => vi.fn());
const revalidateSite = vi.hoisted(() => vi.fn(async () => ({ ok: true })));
const dialog = vi.hoisted(() => ({
  confirm: vi.fn<(options: { text: string }) => Promise<boolean>>(async () => true),
  confirmDanger: vi.fn<(options: { text: string }) => Promise<boolean>>(async () => true),
  toastSuccess: vi.fn<(message: string, options?: unknown) => Promise<void>>(async () => undefined),
  toastError: vi.fn<(message: string) => Promise<void>>(async () => undefined),
  dismissAdminToast: vi.fn(async () => undefined),
}));
const modules = vi.hoisted(() => ({ association_menu: true }));

vi.mock("@/lib/admin-api", () => ({ adminFetch }));
vi.mock("@/lib/api", () => ({ publicGet }));
vi.mock("@/lib/revalidate-site", () => ({ revalidateSite }));
vi.mock("@/lib/admin-dialog", () => dialog);
vi.mock("@/components/ui/file-upload", () => ({
  FileUpload: ({ label }: { label: string }) => <p>{label}</p>,
}));
vi.mock("@/lib/modules", async () => {
  const actual = await vi.importActual<typeof import("@/lib/modules")>("@/lib/modules");
  return {
    ...actual,
    getPublicModules: async () => ({ ...actual.PUBLIC_MODULE_DEFAULTS, ...modules }),
  };
});

import AdminAssociacaoEmentaPage from "./page";
import { validateMenuItemForm, menuItemForm } from "@/components/admin/association-menu-item-modal";
import { menuCategoryPayload } from "@/components/admin/association-menu-categories-modal";

const API = "/api/admin/associacao/ementa";

function menu(): AdminMenu {
  return {
    categories: [
      { id: "c1", name: "Pratos do dia", subtitle: null, slug: "pratos-do-dia", compact: false, sortOrder: 1 },
      { id: "c2", name: "Bebidas", subtitle: null, slug: "bebidas", compact: true, sortOrder: 2 },
    ],
    items: [
      {
        id: "i1",
        categoryId: "c1",
        name: "Bitoque da casa",
        description: "Com ovo estrelado.",
        priceCents: 1150,
        imageUrl: null,
        available: true,
        featured: true,
        sortOrder: 1,
      },
      {
        id: "i2",
        categoryId: "c1",
        name: "Arroz de pato",
        description: null,
        priceCents: 1300,
        imageUrl: null,
        available: false,
        featured: false,
        sortOrder: 2,
      },
      {
        id: "i3",
        categoryId: "c2",
        name: "Imperial",
        description: null,
        priceCents: 120,
        imageUrl: null,
        available: true,
        featured: false,
        sortOrder: 1,
      },
    ],
  };
}

function route(handlers: Record<string, unknown> = {}) {
  adminFetch.mockImplementation(async (path: string, init?: RequestInit) => {
    const key = `${init?.method ?? "GET"} ${path}`;
    if (key in handlers) {
      const out = handlers[key];
      if (out instanceof Error) throw out;
      return out;
    }
    if (key === `GET ${API}`) return menu();
    return {};
  });
}

function calls(method: string, path: string) {
  return adminFetch.mock.calls.filter(([p, init]) => p === path && ((init as RequestInit)?.method ?? "GET") === method);
}

beforeEach(() => {
  modules.association_menu = true;
  adminFetch.mockReset();
  publicGet.mockReset();
  publicGet.mockResolvedValue({ associationLogoKey: null, categories: [], clubName: null, updatedAt: null });
  revalidateSite.mockClear();
  Object.values(dialog).forEach((fn) => fn.mockClear());
  route();
});
afterEach(cleanup);

describe("Ementa (backoffice)", () => {
  it("lists dishes with counts per category and filters them", async () => {
    render(<AdminAssociacaoEmentaPage />);
    expect(await screen.findByText("Bitoque da casa")).toBeTruthy();
    expect(screen.getByText(/O que mudares aqui aparece logo em/)).toBeTruthy();
    const tabs = screen.getByRole("tablist", { name: "Filtrar por categoria" });
    expect(within(tabs).getAllByRole("tab").map((t) => t.textContent)).toEqual([
      "Todos3",
      "Pratos do dia2",
      "Bebidas1",
    ]);
    fireEvent.click(within(tabs).getByRole("tab", { name: /Bebidas/ }));
    expect(screen.queryByText("Bitoque da casa")).toBeNull();
    expect(screen.getByText("Imperial")).toBeTruthy();
    expect(screen.getByText("Bebidas · 1,20 €")).toBeTruthy();
  });

  it("marks a dish sold out with one click and publishes the site", async () => {
    render(<AdminAssociacaoEmentaPage />);
    const toggle = await screen.findByRole("switch", { name: "Bitoque da casa: disponível" });
    expect(toggle.getAttribute("aria-checked")).toBe("true");
    fireEvent.click(toggle);
    expect(screen.getByRole("switch", { name: "Bitoque da casa: esgotado" }).getAttribute("aria-checked")).toBe(
      "false",
    );
    await waitFor(() => expect(dialog.toastSuccess).toHaveBeenCalled());
    expect(calls("PATCH", `${API}/pratos/i1/disponibilidade`)[0][1]).toMatchObject({
      body: JSON.stringify({ available: false }),
    });
    expect(revalidateSite).toHaveBeenCalledWith(["associacao"]);
    expect(dialog.toastSuccess.mock.calls[0][0]).toBe("«Bitoque da casa» aparece como esgotado.");
  });

  it("puts the switch back when the API refuses", async () => {
    route({ [`PATCH ${API}/pratos/i2/disponibilidade`]: new Error("Sem permissão.") });
    render(<AdminAssociacaoEmentaPage />);
    fireEvent.click(await screen.findByRole("switch", { name: "Arroz de pato: esgotado" }));
    await waitFor(() => expect(dialog.toastError).toHaveBeenCalled());
    expect(screen.getByRole("switch", { name: "Arroz de pato: esgotado" })).toBeTruthy();
  });

  it("moves a dish down inside its category", async () => {
    render(<AdminAssociacaoEmentaPage />);
    expect((await screen.findByRole("button", { name: "Subir «Bitoque da casa»" })).hasAttribute("disabled")).toBe(
      true,
    );
    fireEvent.click(screen.getByRole("button", { name: "Descer «Bitoque da casa»" }));
    await waitFor(() => expect(calls("PATCH", `${API}/pratos/reordenar`)).toHaveLength(1));
    expect(calls("PATCH", `${API}/pratos/reordenar`)[0][1]).toMatchObject({
      body: JSON.stringify({ ids: ["i2", "i1"] }),
    });
  });

  it("creates a dish from the modal", async () => {
    render(<AdminAssociacaoEmentaPage />);
    await screen.findByText("Bitoque da casa");
    fireEvent.click(await screen.findByRole("button", { name: "Novo prato" }));
    const modal = screen.getByRole("dialog", { name: "Novo prato" });
    fireEvent.click(within(modal).getByRole("button", { name: "Guardar" }));
    expect(await within(modal).findByText("Escreve o nome do prato.")).toBeTruthy();
    expect(within(modal).getByText("Indica o preço, por exemplo 11,50.")).toBeTruthy();
    fireEvent.change(within(modal).getByLabelText(/^Nome/), { target: { value: "  Prego em prato " } });
    fireEvent.change(within(modal).getByLabelText(/^Preço/), { target: { value: "9,5" } });
    fireEvent.click(within(modal).getByLabelText("Destacar como prato do dia"));
    fireEvent.click(within(modal).getByRole("button", { name: "Guardar" }));
    await waitFor(() => expect(calls("POST", `${API}/pratos`)).toHaveLength(1));
    expect(JSON.parse(calls("POST", `${API}/pratos`)[0][1].body as string)).toEqual({
      name: "Prego em prato",
      categoryId: "c1",
      priceCents: 950,
      description: null,
      imageUrl: null,
      featured: true,
      available: true,
    });
    await waitFor(() => expect(screen.queryByRole("dialog", { name: "Novo prato" })).toBeNull());
  });

  it("edits and deletes a dish", async () => {
    render(<AdminAssociacaoEmentaPage />);
    const row = (await screen.findByText("Imperial")).closest("li")!;
    fireEvent.click(within(row).getByRole("button", { name: "Editar" }));
    const modal = screen.getByRole("dialog", { name: "Editar prato" });
    expect((within(modal).getByLabelText(/^Preço/) as HTMLInputElement).value).toBe("1,20");
    fireEvent.click(within(modal).getByRole("button", { name: "Eliminar" }));
    await waitFor(() => expect(calls("DELETE", `${API}/pratos/i3`)).toHaveLength(1));
    expect(dialog.confirmDanger).toHaveBeenCalledWith({ text: "Apagar «Imperial»? Esta ação é permanente." });
  });

  it("manages categories: create, protect non-empty ones, reorder", async () => {
    render(<AdminAssociacaoEmentaPage />);
    await screen.findByText("Bitoque da casa");
    fireEvent.click(await screen.findByRole("button", { name: "Gerir categorias" }));
    const modal = screen.getByRole("dialog", { name: "Gerir categorias" });
    for (const btn of within(modal).getAllByRole("button", { name: "Apagar" })) {
      expect(btn.hasAttribute("disabled")).toBe(true);
    }
    fireEvent.click(within(modal).getByRole("button", { name: "Adicionar" }));
    expect(within(modal).getByText("Escreve o nome da categoria.")).toBeTruthy();
    fireEvent.change(modal.querySelector("#ementa-cat-new-name")!, { target: { value: "Petiscos" } });
    fireEvent.click(within(modal).getByRole("button", { name: "Adicionar" }));
    await waitFor(() => expect(calls("POST", `${API}/categorias`)).toHaveLength(1));
    fireEvent.click(within(modal).getByRole("button", { name: "Descer «Pratos do dia»" }));
    await waitFor(() => expect(calls("PATCH", `${API}/categorias/reordenar`)).toHaveLength(1));
    expect(calls("PATCH", `${API}/categorias/reordenar`)[0][1]).toMatchObject({
      body: JSON.stringify({ ids: ["c2", "c1"] }),
    });
  });

  it("renames a category", async () => {
    render(<AdminAssociacaoEmentaPage />);
    await screen.findByText("Bitoque da casa");
    fireEvent.click(await screen.findByRole("button", { name: "Gerir categorias" }));
    const modal = screen.getByRole("dialog", { name: "Gerir categorias" });
    fireEvent.change(modal.querySelector("#ementa-cat-c2-name")!, { target: { value: "Bebidas frescas" } });
    const save = within(modal).getAllByRole("button", { name: "Guardar" })[1];
    fireEvent.click(save);
    await waitFor(() => expect(calls("PUT", `${API}/categorias/c2`)).toHaveLength(1));
    expect(JSON.parse(calls("PUT", `${API}/categorias/c2`)[0][1].body as string)).toEqual({
      name: "Bebidas frescas",
      subtitle: null,
      compact: true,
    });
  });

  it("opens the printable QR card", async () => {
    render(<AdminAssociacaoEmentaPage />);
    await screen.findByText("Bitoque da casa");
    fireEvent.click(await screen.findByRole("button", { name: "QR Code para imprimir" }));
    const modal = screen.getByRole("dialog", { name: "Cartão de mesa" });
    expect(await within(modal).findAllByRole("img", { name: /Código QR/ })).toHaveLength(2);
    expect(within(modal).getByText("Papel claro · gasta pouca tinta")).toBeTruthy();
    expect(within(modal).getByRole("button", { name: "Descarregar QR (SVG): Fundo escuro" })).toBeTruthy();
    const print = vi.fn();
    window.print = print;
    fireEvent.click(within(modal).getByRole("button", { name: "Imprimir em A6: Papel claro · gasta pouca tinta" }));
    const root = await screen.findByTestId("menu-print-root");
    expect(root.parentElement).toBe(document.body);
    expect(root.querySelector("[data-menu-card=\"light\"]")).toBeTruthy();
    // White logo lettering prints inside a dark seal on light paper, colours kept.
    const seal = root.querySelector<HTMLElement>('[data-logo-medallion="card"]')!;
    expect(seal.className).toContain("bg-[#121216]");
    expect(seal.className).toContain("aspect-square");
    expect(seal.style.width).toBe(seal.style.height);
    expect(seal.querySelector("img")?.className).toContain("object-contain");
    expect(seal.style.getPropertyValue("print-color-adjust") || seal.getAttribute("style")).toContain("exact");
    expect(modal.querySelectorAll('[data-menu-card="dark"] [data-logo-medallion]')).toHaveLength(0);
    expect(root.textContent).toContain("Ementa digital");
    await waitFor(() => expect(print).toHaveBeenCalled());
    window.dispatchEvent(new Event("afterprint"));
    await waitFor(() => expect(screen.queryByTestId("menu-print-root")).toBeNull());
  });

  it("prints other sizes and cut sheets, and can open one category", async () => {
    render(<AdminAssociacaoEmentaPage />);
    await screen.findByText("Bitoque da casa");
    fireEvent.click(await screen.findByRole("button", { name: "QR Code para imprimir" }));
    const modal = screen.getByRole("dialog", { name: "Cartão de mesa" });
    await within(modal).findAllByRole("img", { name: /Código QR/ });
    const size = within(modal).getByLabelText("Tamanho de impressão") as HTMLSelectElement;
    expect(size.value).toBe("a6");
    expect(modal.querySelector('[data-menu-preview="a6"]')).toBeTruthy();

    const print = vi.fn();
    window.print = print;
    const printWith = async (key: string, label: string) => {
      fireEvent.change(size, { target: { value: key } });
      fireEvent.click(within(modal).getByRole("button", { name: `${label}: Fundo escuro` }));
      const root = await screen.findByTestId("menu-print-root");
      const css = root.querySelector("style")?.textContent ?? "";
      const cards = root.querySelectorAll('[data-menu-card="dark"]');
      const width = (cards[0] as HTMLElement).style.width;
      window.dispatchEvent(new Event("afterprint"));
      await waitFor(() => expect(screen.queryByTestId("menu-print-root")).toBeNull());
      return { css, count: cards.length, width };
    };

    expect(await printWith("a5", "Imprimir em A5")).toEqual({
      css: expect.stringContaining("@page { size: A5; margin: 0; }"),
      count: 1,
      width: "148mm",
    });
    expect(await printWith("a4", "Imprimir em A4")).toMatchObject({ count: 1, width: "210mm" });
    expect(await printWith("a7", "Imprimir em A7")).toMatchObject({ count: 1, width: "74mm" });
    expect(await printWith("a4-4xa6", "Imprimir folha A4 (4× A6)")).toEqual({
      css: expect.stringContaining("@page { size: A4; margin: 0; }"),
      count: 4,
      width: "105mm",
    });
    expect(await printWith("a4-8xa7", "Imprimir folha A4 (8× A7)")).toEqual({
      css: expect.stringContaining("@page { size: A4 landscape; margin: 0; }"),
      count: 8,
      width: "74mm",
    });

    const destination = within(modal).getByLabelText("Destino do QR") as HTMLSelectElement;
    expect(Array.from(destination.options).map((o) => o.value)).toEqual(["", "pratos-do-dia", "bebidas"]);
    fireEvent.change(destination, { target: { value: "bebidas" } });
    expect(
      await within(modal).findAllByRole("img", { name: "Código QR da ementa: http://localhost:3000/associacao/ementa/bebidas" }),
    ).toHaveLength(2);
    expect(modal.querySelector("[data-menu-card-category]")?.textContent).toBe("Bebidas");
  });

  it("explains how to switch it on when the module is off", async () => {
    modules.association_menu = false;
    render(<AdminAssociacaoEmentaPage />);
    expect(await screen.findByText(/A ementa digital está desligada/)).toBeTruthy();
    expect(adminFetch).not.toHaveBeenCalled();
  });
});

describe("form helpers", () => {
  it("rejects prices above the ceiling and long descriptions", () => {
    const base = menuItemForm(null, "c1");
    const out = validateMenuItemForm({ ...base, name: "X", price: "10000", description: "a".repeat(501) });
    expect(out.ok).toBe(false);
    if (!out.ok) {
      expect(out.errors.price).toBe("O preço máximo é 9999,99 €.");
      expect(out.errors.description).toMatch(/500/);
    }
    const noCategory = validateMenuItemForm({ ...base, name: "X", price: "1", categoryId: "" });
    expect(noCategory.ok).toBe(false);
  });

  it("trims category fields", () => {
    expect(menuCategoryPayload({ name: "  ", subtitle: "", compact: false })).toBeNull();
    expect(menuCategoryPayload({ name: " Petiscos ", subtitle: "  ", compact: true })).toEqual({
      name: "Petiscos",
      subtitle: null,
      compact: true,
    });
  });
});
