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
  usePathname: () => "/admin/enrollments",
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
vi.mock("@/components/admin/new-athlete-modal", () => ({
  NewAthleteModal: ({ title, prefill }: { title: string; prefill: { fullName: string } }) => (
    <div role="dialog" aria-label={title}>
      {prefill.fullName}
    </div>
  ),
}));

import { ApiError } from "@/lib/admin-api";
import AdminEnrollmentsPage from "./page";

const ana = {
  id: "e1",
  name: "Ana Silva",
  email: "ana@exemplo.pt",
  phone: "912345678",
  message: "Quero experimentar.",
  status: "NEW",
  createdAt: "2026-12-01T10:00:00.000Z",
  erasedAt: null,
  convertedMemberId: null,
};

let patchResult: (body: Record<string, unknown>) => unknown;

function mockApi() {
  adminFetch.mockImplementation(async (path: string, init?: RequestInit) => {
    if (!init?.method || init.method === "GET") {
      if (path.startsWith("/api/admin/enrollments?")) return { items: [ana], total: 1, page: 1, limit: 25 };
      if (path === "/api/admin/modalities") return [];
      if (path.endsWith("/gdpr-export")) return { name: ana.name };
      throw new Error(`unexpected GET ${path}`);
    }
    if (init.method === "PATCH" && path === "/api/admin/enrollments/e1") {
      return patchResult(JSON.parse(String(init.body)));
    }
    if (path.endsWith("/status")) return { ...ana, ...JSON.parse(String(init.body)) };
    return {};
  });
}

const writes = () => adminFetch.mock.calls.filter(([, init]) => init?.method && init.method !== "GET");

async function openRequest() {
  const user = userEvent.setup({ delay: null });
  render(<AdminEnrollmentsPage />);
  await user.click((await screen.findAllByRole("button", { name: "Ver pedido" }))[0]!);
  const detail = (await screen.findByRole("button", { name: "Editar contacto" })).closest("aside")!;
  return { user, detail };
}

beforeEach(() => {
  vi.clearAllMocks();
  Element.prototype.scrollIntoView = vi.fn();
  window.matchMedia = vi.fn(() => ({ matches: true })) as unknown as typeof window.matchMedia;
  useSession.mockReturnValue({ data: { user: { id: "u1", role: "ADMIN" } }, isPending: false });
  patchResult = (body) => ({ ...ana, ...body });
  mockApi();
});
afterEach(cleanup);

// Whole forms typed key by key: keep headroom when the suite runs with coverage on a busy machine.
vi.setConfig({ testTimeout: 15_000 });

describe("Admin Pedidos de inscrição — «Editar contacto»", () => {
  it("shows the invalid fields under them and saves the normalised contact once fixed", async () => {
    const { user, detail } = await openRequest();
    await user.click(within(detail).getByRole("button", { name: "Editar contacto" }));
    const modal = await screen.findByRole("dialog");

    const name = within(modal).getByLabelText(/^Nome/);
    const email = within(modal).getByLabelText(/^Email/);
    const phone = within(modal).getByLabelText("Telefone");
    await user.clear(name);
    await user.clear(email);
    await user.type(email, "ana@exemplo");
    await user.clear(phone);
    await user.type(phone, "12");
    await user.click(within(modal).getByRole("button", { name: "Guardar" }));

    expect(await within(modal).findByText("Indica o nome.")).toBeTruthy();
    expect(within(modal).getByText("Email inválido. Exemplo: nome@clube.pt.")).toBeTruthy();
    for (const field of [name, email, phone]) expect(field.getAttribute("aria-invalid")).toBe("true");
    await waitFor(() => expect(document.activeElement).toBe(name));
    expect(writes()).toHaveLength(0);

    await user.type(name, "Ana Sofia Silva");
    await user.clear(email);
    await user.type(email, " Ana@Exemplo.PT ");
    await user.clear(phone);
    await user.type(phone, "912 345 678");
    await user.click(within(modal).getByRole("button", { name: "Guardar" }));

    await waitFor(() => expect(writes()).toHaveLength(1));
    expect(JSON.parse(String(writes()[0]![1].body))).toMatchObject({
      name: "Ana Sofia Silva",
      email: "ana@exemplo.pt",
    });
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(await screen.findByText("Pedido atualizado.")).toBeTruthy();
  });

  it("puts an API message about the email under the email field", async () => {
    patchResult = () => {
      throw new ApiError(400, "Email inválido.", { message: ["Email inválido."] });
    };
    const { user, detail } = await openRequest();
    await user.click(within(detail).getByRole("button", { name: "Editar contacto" }));
    const modal = await screen.findByRole("dialog");
    await user.click(within(modal).getByRole("button", { name: "Guardar" }));

    expect(await within(modal).findByText("Email inválido.")).toBeTruthy();
    expect(within(modal).getByLabelText(/^Email/).getAttribute("aria-invalid")).toBe("true");
  });
});

describe("Admin Pedidos de inscrição — ações", () => {
  it("marks as handled, resends the email and deletes the request", async () => {
    const { user, detail } = await openRequest();

    await user.click(within(detail).getByRole("button", { name: "Reenviar email" }));
    await waitFor(() => expect(screen.getByText("Email reencaminhado para a fila.")).toBeTruthy());

    await user.click(within(detail).getByRole("button", { name: "Marcar como tratada" }));
    await waitFor(() => expect(screen.getByText("Estado atualizado.")).toBeTruthy());
    // A handled request can be reopened, and is not resent any more.
    expect(within(detail).getByRole("button", { name: "Reabrir" })).toBeTruthy();
    expect(within(detail).queryByRole("button", { name: "Reenviar email" })).toBeNull();

    await user.click(within(detail).getByRole("button", { name: "Eliminar pedido" }));
    expect(dialog.confirmDanger).toHaveBeenCalled();
    await waitFor(() =>
      expect(writes().some(([p, i]) => p === "/api/admin/enrollments/e1" && i.method === "DELETE")).toBe(true),
    );
  });

  it("opens «Converter em atleta» with the request's name", async () => {
    const { user, detail } = await openRequest();
    await user.click(within(detail).getByRole("button", { name: "Converter em atleta" }));
    const modal = await screen.findByRole("dialog", { name: "Converter em atleta" });
    expect(modal.textContent).toContain("Ana Silva");
  });

  it("anonymises the request (RGPD) after confirmation", async () => {
    const { user, detail } = await openRequest();
    await user.click(within(detail).getByRole("button", { name: "Apagar dados RGPD" }));
    await waitFor(() =>
      expect(writes().some(([p]) => p === "/api/admin/enrollments/e1/gdpr-erase")).toBe(true),
    );
    expect(await screen.findByText("Dados pessoais apagados (RGPD).")).toBeTruthy();
  });
});
