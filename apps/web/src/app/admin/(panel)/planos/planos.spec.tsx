/** @vitest-environment jsdom */

import { cleanup, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const useSession = vi.hoisted(() => vi.fn());
const adminFetch = vi.hoisted(() => vi.fn());
const replace = vi.hoisted(() => vi.fn());
const modules = vi.hoisted(() => ({ current: {} as Record<string, boolean> }));
const dialog = vi.hoisted(() => ({
  confirm: vi.fn(async () => true),
  confirmDanger: vi.fn(async () => true),
  toastError: vi.fn(),
  toastSuccess: vi.fn(),
  dismissAdminToast: vi.fn(),
}));

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), replace, refresh: vi.fn() }),
  usePathname: () => "/admin/planos",
  useSearchParams: () => new URLSearchParams(),
}));
vi.mock("@/lib/auth-client", () => ({ authClient: { useSession } }));
vi.mock("@/lib/admin-api", async () => ({
  ...(await vi.importActual<typeof import("@/lib/admin-api")>("@/lib/admin-api")),
  adminFetch,
}));
vi.mock("@/lib/modules", async () => {
  const actual = await vi.importActual<typeof import("@/lib/modules")>("@/lib/modules");
  return {
    ...actual,
    getPublicModules: async () => ({ ...actual.PUBLIC_MODULE_DEFAULTS, ...modules.current }),
  };
});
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

import AdminPlanosPage from "./page";

const plan = {
  id: "p1",
  name: "Mensal adultos",
  description: null,
  kind: "TRAINING",
  billingCycle: "MONTHLY",
  amountCents: 3500,
  dueDay: 8,
  isPublic: true,
  active: true,
  sortOrder: 1,
};
const quota = { ...plan, id: "p2", name: "Quota anual", kind: "MEMBERSHIP", billingCycle: "ANNUAL", isPublic: false, sortOrder: 2 };

function mockApi() {
  adminFetch.mockImplementation(async (path: string, init?: RequestInit) => {
    if (!init?.method || init.method === "GET") {
      if (path.startsWith("/api/admin/plans")) return [plan, quota];
      throw new Error(`unexpected GET ${path}`);
    }
    return { id: "new" };
  });
}

const writes = () => adminFetch.mock.calls.filter(([, init]) => init?.method && init.method !== "GET");

async function row(name: string): Promise<HTMLElement> {
  const cell = (await screen.findAllByText(name))[0]!;
  return (cell.closest("tr") ?? cell.closest("li") ?? cell.closest("article")) as HTMLElement;
}

beforeEach(() => {
  vi.clearAllMocks();
  modules.current = { payments: true, plans: true, membership: true };
  useSession.mockReturnValue({ data: { user: { id: "u1", role: "ADMIN" } }, isPending: false });
  mockApi();
});
afterEach(cleanup);

// Whole forms typed key by key: keep headroom when the suite runs with coverage on a busy machine.
vi.setConfig({ testTimeout: 15_000 });

describe("Admin Planos", () => {
  it("shows every invalid field under it and creates the plan once fixed", async () => {
    const user = userEvent.setup({ delay: null });
    render(<AdminPlanosPage />);
    await row("Mensal adultos");

    await user.click(screen.getAllByRole("button", { name: "Novo plano" })[0]!);
    const dialogEl = await screen.findByRole("dialog");
    const price = within(dialogEl).getByLabelText(/Preço/);
    const dueDay = within(dialogEl).getByLabelText(/Dia de vencimento/);
    await user.type(price, "vinte");
    await user.clear(dueDay);
    await user.type(dueDay, "31");
    await user.click(within(dialogEl).getByRole("button", { name: "Criar" }));

    const name = within(dialogEl).getByLabelText(/^Nome/);
    expect(await within(dialogEl).findByText("Indica o nome do plano.")).toBeTruthy();
    expect(name.getAttribute("aria-invalid")).toBe("true");
    expect(price.getAttribute("aria-invalid")).toBe("true");
    expect(dueDay.getAttribute("aria-invalid")).toBe("true");
    expect(within(dialogEl).getByText(/Indica um dia de vencimento entre 1 e 28/)).toBeTruthy();
    await waitFor(() => expect(document.activeElement).toBe(name));
    expect(writes()).toHaveLength(0);

    await user.type(name, "Trimestral");
    expect(name.getAttribute("aria-invalid")).toBeNull();
    await user.clear(price);
    await user.type(price, "25,00");
    await user.clear(dueDay);
    await user.type(dueDay, "10");
    await user.click(within(dialogEl).getByRole("button", { name: "Criar" }));

    await waitFor(() => expect(writes()).toHaveLength(1));
    const [path, init] = writes()[0]!;
    expect(path).toBe("/api/admin/plans");
    expect(JSON.parse(String(init.body))).toMatchObject({
      name: "Trimestral",
      amountCents: 2500,
      dueDay: 10,
      kind: "TRAINING",
      billingCycle: "MONTHLY",
    });
  });

  it("edits, deactivates and removes a plan", async () => {
    const user = userEvent.setup({ delay: null });
    render(<AdminPlanosPage />);
    const r = await row("Mensal adultos");

    await user.click(within(r).getByRole("button", { name: "Editar" }));
    const dialogEl = await screen.findByRole("dialog");
    const name = within(dialogEl).getByLabelText(/^Nome/);
    await user.clear(name);
    await user.type(name, "Mensal");
    await user.click(within(dialogEl).getByRole("button", { name: "Guardar alterações" }));
    await waitFor(() =>
      expect(writes().some(([p, i]) => p === "/api/admin/plans/p1" && i.method === "PATCH")).toBe(true),
    );

    await user.click(within(await row("Mensal adultos")).getByRole("button", { name: "Desativar" }));
    await waitFor(() =>
      expect(
        writes().some(([, i]) => i.body === JSON.stringify({ active: false, isPublic: false })),
      ).toBe(true),
    );

    await user.click(within(await row("Quota anual")).getByRole("button", { name: "Remover" }));
    expect(dialog.confirmDanger).toHaveBeenCalled();
    await waitFor(() =>
      expect(writes().some(([p, i]) => p === "/api/admin/plans/p2" && i.method === "DELETE")).toBe(true),
    );
  });

  it("filters by kind and hides training plans when the «Planos» module is off", async () => {
    const user = userEvent.setup({ delay: null });
    render(<AdminPlanosPage />);
    await row("Mensal adultos");
    await user.click(screen.getByRole("button", { name: "Quota" }));
    await waitFor(() =>
      expect(adminFetch.mock.calls.some(([p]) => String(p).includes("kind=MEMBERSHIP"))).toBe(true),
    );

    cleanup();
    modules.current = { payments: true, plans: false, membership: true };
    render(<AdminPlanosPage />);
    await row("Quota anual");
    expect(screen.queryByText("Mensal adultos")).toBeNull();
  });

  it("goes back to Módulos when no kind of plan is on", async () => {
    modules.current = { payments: false, plans: false, membership: false };
    render(<AdminPlanosPage />);
    await waitFor(() => expect(replace).toHaveBeenCalledWith("/admin/modulos?aviso=planos"));
  });
});
