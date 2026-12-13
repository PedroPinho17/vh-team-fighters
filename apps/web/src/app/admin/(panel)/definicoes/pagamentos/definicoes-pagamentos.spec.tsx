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
  usePathname: () => "/admin/definicoes/pagamentos",
  useSearchParams: () => new URLSearchParams(),
}));
vi.mock("@/lib/auth-client", () => ({ authClient: { useSession } }));
vi.mock("@/lib/admin-api", async () => ({
  ...(await vi.importActual<typeof import("@/lib/admin-api")>("@/lib/admin-api")),
  adminFetch,
}));
vi.mock("@/lib/modules", async () => {
  const actual = await vi.importActual<typeof import("@/lib/modules")>("@/lib/modules");
  return { ...actual, getPublicModules: async () => ({ ...actual.PUBLIC_MODULE_DEFAULTS, payments: true }) };
});
vi.mock("@/lib/admin-dialog", () => dialog);

import AdminBillingSettingsPage from "./page";

const settings = {
  id: "bs1",
  registrationFeeCents: 2500,
  chargeRegistrationOnReactivate: false,
  prorateFirstMonth: false,
  whatsappGroupName: null,
  monthlyDueDay: 8,
  monthlyGenerateDay: 1,
  graceDaysBeforeOverdue: 5,
  daysBeforeDueReminder: 3,
  daysAfterOverdueReminder: 2,
  paymentInstructions: null,
  updatedAt: "2026-12-01T10:00:00Z",
};
const group = {
  id: "g1",
  name: "Artes marciais",
  monthlyPriceCents: 3500,
  addOnPriceCents: 1000,
  sortOrder: 1,
  active: true,
  amountPendingConfirmation: false,
};

beforeEach(() => {
  vi.clearAllMocks();
  useSession.mockReturnValue({ data: { user: { id: "u1", role: "ADMIN" } }, isPending: false });
  adminFetch.mockImplementation(async (path: string, init?: RequestInit) => {
    if (!init?.method || init.method === "GET") {
      if (path === "/api/admin/billing-settings") return settings;
      if (path === "/api/admin/price-groups") return { items: [group] };
      if (path === "/api/admin/modalities") return [];
      throw new Error(`unexpected GET ${path}`);
    }
    if (path === "/api/admin/billing-settings") return { ...settings, ...JSON.parse(String(init.body)) };
    return { id: "g2" };
  });
});
afterEach(cleanup);

// Whole forms typed key by key: keep headroom when the suite runs with coverage on a busy machine.
vi.setConfig({ testTimeout: 15_000 });

const writes = () => adminFetch.mock.calls.filter(([, init]) => init?.method && init.method !== "GET");

describe("Definições de pagamentos", () => {
  it("keeps the due day between 1 and 28, under the field, and saves once fixed", async () => {
    const user = userEvent.setup({ delay: null });
    render(<AdminBillingSettingsPage />);
    const due = (await screen.findByLabelText(/Dia de vencimento|vencimento/)) as HTMLInputElement;
    await waitFor(() => expect(due.value).toBe("8"));

    await user.clear(due);
    await user.type(due, "31");
    await user.click(screen.getByRole("button", { name: "Guardar regras" }));
    expect(due.getAttribute("aria-invalid")).toBe("true");
    expect(due.getAttribute("aria-describedby")).toContain("-monthlyDueDay-err");
    await waitFor(() => expect(document.activeElement).toBe(due));
    expect(writes()).toHaveLength(0);

    await user.clear(due);
    await user.type(due, "10");
    await user.click(screen.getByRole("button", { name: "Guardar regras" }));
    await waitFor(() => expect(writes()).toHaveLength(1));
    expect(JSON.parse(String(writes()[0]![1].body))).toMatchObject({ monthlyDueDay: 10 });
    expect(await screen.findByText("Regras de cobrança guardadas.")).toBeTruthy();
  });

  it("asks for the group name and monthly amount, then creates the group", async () => {
    const user = userEvent.setup({ delay: null });
    render(<AdminBillingSettingsPage />);
    await screen.findAllByText("Artes marciais");
    await user.click(screen.getByRole("button", { name: "Novo grupo" }));
    const modal = await screen.findByRole("dialog");
    await user.click(within(modal).getByRole("button", { name: "Guardar" }));

    expect(await within(modal).findByText("Indica o nome do grupo.")).toBeTruthy();
    expect(within(modal).getByText(/Indica o valor mensal em euros/)).toBeTruthy();
    const name = within(modal).getByLabelText(/^Nome/);
    expect(name.getAttribute("aria-invalid")).toBe("true");
    expect(writes()).toHaveLength(0);

    await user.type(name, "Fitness");
    await user.type(within(modal).getByLabelText(/Mensal/), "30,00");
    await user.click(within(modal).getByRole("button", { name: "Guardar" }));
    await waitFor(() => expect(writes()).toHaveLength(1));
    const [path, init] = writes()[0]!;
    expect(path).toBe("/api/admin/price-groups");
    expect(JSON.parse(String(init.body))).toMatchObject({ name: "Fitness", monthlyPriceCents: 3000 });
  });

  it("deletes a price group after confirmation", async () => {
    const user = userEvent.setup({ delay: null });
    render(<AdminBillingSettingsPage />);
    await screen.findAllByText("Artes marciais");
    await user.click(screen.getAllByRole("button", { name: /Remover|Eliminar|Apagar/ })[0]!);
    await waitFor(() =>
      expect(writes().some(([p, i]) => p === "/api/admin/price-groups/g1" && i.method === "DELETE")).toBe(true),
    );
  });
});
