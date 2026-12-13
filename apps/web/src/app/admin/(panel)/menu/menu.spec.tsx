/** @vitest-environment jsdom */

import { cleanup, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const useSession = vi.hoisted(() => vi.fn());
const adminFetch = vi.hoisted(() => vi.fn());
const dialog = vi.hoisted(() => ({
  confirm: vi.fn(async () => true),
  confirmDanger: vi.fn(async () => true),
  toastError: vi.fn(),
  toastSuccess: vi.fn(),
  dismissAdminToast: vi.fn(),
}));

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), refresh: vi.fn() }),
  usePathname: () => "/admin/menu",
  useSearchParams: () => new URLSearchParams(),
}));
vi.mock("@/lib/auth-client", () => ({ authClient: { useSession } }));
vi.mock("@/lib/admin-api", async () => ({
  ...(await vi.importActual<typeof import("@/lib/admin-api")>("@/lib/admin-api")),
  adminFetch,
}));
vi.mock("@/lib/admin-dialog", () => dialog);
vi.mock("@/lib/revalidate-site", () => ({ revalidateSite: vi.fn(async () => ({ ok: true, tags: [] })) }));
vi.mock("@/hooks/use-translation-summary", () => ({
  useTranslationSummary: () => ({ summary: null, refresh: vi.fn() }),
}));
vi.mock("@/hooks/use-deepl-status", () => ({ useDeeplStatus: () => ({ deeplConfigured: false }) }));
vi.mock("@/hooks/use-admin-edit-query", () => ({
  useAdminEditQuery: vi.fn(),
  scrollToTranslationsSection: vi.fn(),
}));
vi.mock("@/components/admin/entity-translations-panel", () => ({
  EntityTranslationsPanel: () => null,
  UNSAVED_PT_REASON: "Guarda primeiro",
}));

import { ApiError } from "@/lib/admin-api";
import AdminMenuPage from "./page";

const faq = {
  id: "n1",
  key: "faq",
  parentId: null,
  href: "/faq",
  label: "FAQ",
  sortOrder: 1,
  visible: true,
  openInNewTab: false,
  publicHiddenReason: null,
  children: [],
};
const contactos = { ...faq, id: "n2", key: "contactos", href: "/contactos", label: "Contactos", sortOrder: 2 };

function mockApi(onWrite?: (path: string, init: RequestInit) => unknown) {
  adminFetch.mockImplementation(async (path: string, init?: RequestInit) => {
    if (!init?.method || init.method === "GET") {
      if (path === "/api/admin/nav") return [faq, contactos];
      if (path === "/api/admin/nav/page-options") return [{ slug: "equipa", title: "Equipa", status: "PUBLISHED" }];
      throw new Error(`unexpected GET ${path}`);
    }
    return onWrite ? onWrite(path, init) : {};
  });
}

/** A row of «Itens do menu» (the same names also appear in the «Dentro de» select). */
async function listItem(name: string): Promise<HTMLElement> {
  const list = await screen.findByRole("list", { name: "Itens do menu" });
  return (await within(list).findByText(name)).closest("li") as HTMLElement;
}

const writes = () => adminFetch.mock.calls.filter(([, init]) => init?.method && init.method !== "GET");

beforeEach(() => {
  vi.clearAllMocks();
  window.scrollTo = vi.fn();
  useSession.mockReturnValue({ data: { user: { id: "u1", role: "ADMIN" } }, isPending: false });
});
afterEach(cleanup);

// Whole forms typed key by key: keep headroom when the suite runs with coverage on a busy machine.
vi.setConfig({ testTimeout: 15_000 });

describe("Admin Menu", () => {
  it("lists the items and adds one, with the key following the name", async () => {
    const user = userEvent.setup({ delay: null });
    mockApi();
    render(<AdminMenuPage />);
    await listItem("Contactos");

    await user.type(screen.getByLabelText(/Nome no menu/), "Equipa Júnior");
    expect((screen.getByLabelText(/^Chave/) as HTMLInputElement).value).toBe("equipa_junior");
    await user.type(screen.getByLabelText("Para onde leva"), "/equipa");
    await user.click(screen.getByRole("button", { name: "Adicionar ao menu" }));

    await waitFor(() => expect(writes()).toHaveLength(1));
    const [path, init] = writes()[0]!;
    expect(path).toBe("/api/admin/nav");
    expect(JSON.parse(String(init.body))).toMatchObject({
      label: "Equipa Júnior",
      key: "equipa_junior",
      href: "/equipa",
      parentId: null,
    });
  });

  it("shows each problem under its field (aria-invalid, focus) and sends nothing", async () => {
    const user = userEvent.setup({ delay: null });
    mockApi();
    render(<AdminMenuPage />);
    await listItem("Contactos");

    const key = screen.getByLabelText(/^Chave/);
    await user.type(key, "Chave Má");
    await user.type(screen.getByLabelText("Para onde leva"), "javascript:alert(1)");
    await user.click(screen.getByRole("button", { name: "Adicionar ao menu" }));

    const label = screen.getByLabelText(/Nome no menu/);
    expect(await screen.findByText("Indica o nome do item.")).toBeTruthy();
    expect(label.getAttribute("aria-invalid")).toBe("true");
    expect(key.getAttribute("aria-invalid")).toBe("true");
    expect(key.getAttribute("aria-describedby")).toContain("menu-key-hint");
    expect(screen.getByText(/A ligação tem de começar por/)).toBeTruthy();
    await waitFor(() => expect(document.activeElement).toBe(label));
    expect(writes()).toHaveLength(0);

    await user.type(label, "x");
    expect(label.getAttribute("aria-invalid")).toBeNull();
    expect(screen.queryByText("Indica o nome do item.")).toBeNull();
  });

  it("puts an API conflict on the key under the key field", async () => {
    const user = userEvent.setup({ delay: null });
    const message = "Já existe um item de menu com esta chave.";
    mockApi(() => {
      throw new ApiError(409, message, { message });
    });
    render(<AdminMenuPage />);
    await listItem("Contactos");

    await user.type(screen.getByLabelText(/Nome no menu/), "FAQ");
    await user.click(screen.getByRole("button", { name: "Adicionar ao menu" }));

    expect(await screen.findByText(message)).toBeTruthy();
    expect(screen.getByLabelText(/^Chave/).getAttribute("aria-invalid")).toBe("true");
    expect(dialog.toastError).toHaveBeenCalled();
  });

  it("edits, hides, moves and deletes items", async () => {
    const user = userEvent.setup({ delay: null });
    mockApi();
    render(<AdminMenuPage />);
    const row = await listItem("FAQ");

    await user.click(within(row).getByRole("button", { name: "Editar" }));
    expect(await screen.findByText("A editar «FAQ»")).toBeTruthy();
    const label = screen.getByLabelText(/Nome no menu/) as HTMLInputElement;
    await user.clear(label);
    await user.type(label, "Perguntas");
    await user.click(screen.getByRole("button", { name: "Guardar alterações" }));
    await waitFor(() =>
      expect(writes().some(([p, i]) => p === "/api/admin/nav/n1" && i.method === "PATCH")).toBe(true),
    );

    await user.click(within(row).getByRole("button", { name: "Ocultar" }));
    await waitFor(() =>
      expect(writes().some(([, i]) => i.body === JSON.stringify({ visible: false }))).toBe(true),
    );

    await user.click(within(row).getByRole("button", { name: "Descer «FAQ»" }));
    await waitFor(() => expect(writes().some(([p]) => p === "/api/admin/nav/reorder")).toBe(true));

    await user.click(within(row).getByRole("button", { name: "Apagar" }));
    expect(dialog.confirmDanger).toHaveBeenCalled();
    await waitFor(() =>
      expect(writes().some(([p, i]) => p === "/api/admin/nav/n1" && i.method === "DELETE")).toBe(true),
    );
  });

  it("fills the link from a custom page", async () => {
    const user = userEvent.setup({ delay: null });
    mockApi();
    render(<AdminMenuPage />);
    await listItem("Contactos");
    await user.selectOptions(screen.getByLabelText("Escolher página personalizada"), "equipa");
    expect((screen.getByLabelText("Para onde leva") as HTMLInputElement).value).toBe("/equipa");
    expect((screen.getByLabelText(/Nome no menu/) as HTMLInputElement).value).toBe("Equipa");
  });
});
