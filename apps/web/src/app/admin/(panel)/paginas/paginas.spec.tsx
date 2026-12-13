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
  usePathname: () => "/admin/paginas",
  useSearchParams: () => new URLSearchParams(),
}));
vi.mock("@/lib/auth-client", () => ({ authClient: { useSession } }));
vi.mock("@/lib/admin-api", async () => ({
  ...(await vi.importActual<typeof import("@/lib/admin-api")>("@/lib/admin-api")),
  adminFetch,
}));
vi.mock("@/lib/admin-dialog", () => dialog);
vi.mock("@/lib/revalidate-site", () => ({ revalidateSite: vi.fn(async () => ({ ok: true, tags: [] })) }));
vi.mock("@/hooks/use-admin-form-draft", () => ({
  useAdminFormDraft: vi.fn(),
  clearAdminFormDraft: vi.fn(),
}));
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
vi.mock("@/components/markdown-editor", () => ({
  MarkdownEditor: ({ label, value, onChange }: { label: string; value: string; onChange: (v: string) => void }) => (
    <label>
      {label}
      <textarea value={value} onChange={(e) => onChange(e.target.value)} />
    </label>
  ),
}));
vi.mock("@/components/site/page-blocks-renderer", () => ({ PageBlocksRenderer: () => null }));
vi.mock("@/components/ui/file-upload", () => ({ FileUpload: () => null }));

import AdminPaginasPage from "./page";

const pages = [
  { id: "pc1", key: "home.team", title: "A equipa", intro: "", bodyMarkdown: "", seoTitle: "", seoDescription: "" },
  { id: "pc2", key: "contactos", title: "Contactos", intro: "", bodyMarkdown: "", seoTitle: "", seoDescription: "" },
];
const customPages = [
  { id: "cp1", slug: "equipa-junior", title: "Equipa júnior", status: "PUBLISHED", blockCount: 2, updatedAt: "2026-12-01T10:00:00Z" },
];

function mockApi() {
  adminFetch.mockImplementation(async (path: string, init?: RequestInit) => {
    if (!init?.method || init.method === "GET") {
      if (path === "/api/admin/pages") return pages;
      if (path === "/api/admin/custom-pages") return customPages;
      throw new Error(`unexpected GET ${path}`);
    }
    return { id: "new" };
  });
}

const writes = () => adminFetch.mock.calls.filter(([, init]) => init?.method && init.method !== "GET");

beforeEach(() => {
  vi.clearAllMocks();
  useSession.mockReturnValue({ data: { user: { id: "u1", role: "ADMIN" } }, isPending: false });
  mockApi();
});
afterEach(cleanup);

// Whole forms typed key by key: keep headroom when the suite runs with coverage on a busy machine.
vi.setConfig({ testTimeout: 15_000 });

describe("Admin Páginas — páginas fixas", () => {
  it("asks for the title under the field and saves once it is filled", async () => {
    const user = userEvent.setup({ delay: null });
    render(<AdminPaginasPage />);
    const title = (await screen.findByDisplayValue("A equipa")) as HTMLInputElement;

    await user.clear(title);
    await user.click(screen.getByRole("button", { name: "Guardar página" }));
    expect(await screen.findByText("Indica o título da página.")).toBeTruthy();
    expect(title.getAttribute("aria-invalid")).toBe("true");
    expect(title.getAttribute("aria-describedby")).toBe("page-title-err");
    await waitFor(() => expect(document.activeElement).toBe(title));
    expect(writes()).toHaveLength(0);

    await user.type(title, "Os nossos lutadores");
    expect(title.getAttribute("aria-invalid")).toBeNull();
    await user.click(screen.getByRole("button", { name: "Guardar página" }));
    await waitFor(() => expect(writes()).toHaveLength(1));
    const [path, init] = writes()[0]!;
    expect(path).toBe("/api/admin/pages/home.team");
    expect(JSON.parse(String(init.body))).toMatchObject({ title: "Os nossos lutadores" });
  });

  it("checks the search engine description length", async () => {
    const user = userEvent.setup({ delay: null });
    render(<AdminPaginasPage />);
    await screen.findByDisplayValue("A equipa");
    const seo = screen.getByLabelText("Descrição para motores de pesquisa") as HTMLTextAreaElement;
    // maxLength would cut the text at 500: drop it to reach the validator (like an old, longer value).
    seo.removeAttribute("maxLength");
    await user.click(seo);
    await user.paste("x".repeat(501));
    await user.click(screen.getByRole("button", { name: "Guardar página" }));
    expect(await screen.findByText(/no máximo 500 caracteres/)).toBeTruthy();
    expect(seo.getAttribute("aria-invalid")).toBe("true");
    expect(writes()).toHaveLength(0);
  });
});

describe("Admin Páginas — páginas personalizadas", () => {
  it("names the missing title and the reserved address under their fields", async () => {
    const user = userEvent.setup({ delay: null });
    render(<AdminPaginasPage />);
    await screen.findByDisplayValue("A equipa");
    await user.click(screen.getByRole("button", { name: "Páginas personalizadas" }));
    expect(await screen.findByText("Equipa júnior")).toBeTruthy();

    await user.click(screen.getByRole("button", { name: "Nova página" }));
    const modal = await screen.findByRole("dialog");
    const address = within(modal).getByLabelText(/Endereço da página/);
    await user.type(address, "admin");
    await user.click(within(modal).getByRole("button", { name: "Criar página" }));

    // «Título» also labels the SEO title further down: take the page title by its id.
    const title = modal.querySelector<HTMLInputElement>("#custom-page-title")!;
    expect(await within(modal).findByText("Indica o título da página.")).toBeTruthy();
    expect(title.getAttribute("aria-invalid")).toBe("true");
    expect(title.getAttribute("aria-describedby")).toBe("custom-page-title-err");
    expect(address.getAttribute("aria-invalid")).toBe("true");
    expect(address.getAttribute("aria-describedby")).toBe("custom-page-address-err custom-page-address-preview");
    await waitFor(() => expect(document.activeElement).toBe(title));
    expect(writes()).toHaveLength(0);

    await user.type(title, "Equipa sénior");
    await user.clear(address);
    await user.type(address, "equipa-senior");
    await user.click(within(modal).getByRole("button", { name: "Criar página" }));
    await waitFor(() => expect(writes()).toHaveLength(1));
    expect(JSON.parse(String(writes()[0]![1].body))).toMatchObject({
      title: "Equipa sénior",
      slug: "equipa-senior",
    });
  });

  it("deletes a custom page after confirmation", async () => {
    const user = userEvent.setup({ delay: null });
    render(<AdminPaginasPage />);
    await screen.findByDisplayValue("A equipa");
    await user.click(screen.getByRole("button", { name: "Páginas personalizadas" }));
    await screen.findByText("Equipa júnior");
    await user.click(screen.getByRole("button", { name: /Apagar|Remover|Eliminar/ }));
    expect(dialog.confirmDanger).toHaveBeenCalled();
    await waitFor(() =>
      expect(writes().some(([p, i]) => p === "/api/admin/custom-pages/cp1" && i.method === "DELETE")).toBe(true),
    );
  });
});
