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
  usePathname: () => "/admin/utilizadores",
  useSearchParams: () => new URLSearchParams(),
}));
vi.mock("@/lib/auth-client", () => ({ authClient: { useSession } }));
vi.mock("@/lib/admin-api", async () => ({
  ...(await vi.importActual<typeof import("@/lib/admin-api")>("@/lib/admin-api")),
  adminFetch,
}));
vi.mock("@/lib/admin-dialog", () => dialog);

import { ApiError } from "@/lib/admin-api";
import AdminUtilizadoresPage from "./page";

const me = { id: "me", name: "Pedro", email: "pedro@clube.pt", role: "ADMIN", active: true, createdAt: "2026-01-01T00:00:00Z" };
const rui = { id: "u2", name: "Rui Editor", email: "rui@clube.pt", role: "EDITOR", active: true, createdAt: "2026-02-01T00:00:00Z" };

let postResult: (body: Record<string, unknown>) => unknown;

beforeEach(() => {
  vi.clearAllMocks();
  useSession.mockReturnValue({ data: { user: { id: "me", role: "ADMIN" } }, isPending: false });
  postResult = (body) => ({ user: { ...rui, id: "u3", ...body }, temporaryPassword: "Temp-Pass-123456", emailed: false });
  adminFetch.mockImplementation(async (path: string, init?: RequestInit) => {
    if (!init?.method || init.method === "GET") {
      if (path.includes("role=PRESIDENT")) return { items: [], total: 0, page: 1, limit: 1 };
      if (path.startsWith("/api/admin/users?")) return { items: [me, rui], total: 2, page: 1, limit: 25 };
      throw new Error(`unexpected GET ${path}`);
    }
    if (init.method === "POST" && path === "/api/admin/users") return postResult(JSON.parse(String(init.body)));
    if (path.endsWith("/reset-password")) return { user: rui, temporaryPassword: "Nova-Pass-654321", emailed: false };
    if (init.method === "DELETE") return { deleted: true };
    return { ...rui, ...JSON.parse(String(init.body ?? "{}")) };
  });
});
afterEach(cleanup);

// Whole forms typed key by key: keep headroom when the suite runs with coverage on a busy machine.
vi.setConfig({ testTimeout: 15_000 });

const writes = () => adminFetch.mock.calls.filter(([, init]) => init?.method && init.method !== "GET");

async function rowOf(name: string): Promise<HTMLElement> {
  const cell = (await screen.findAllByText(name))[0]!;
  return (cell.closest("tr") ?? cell.closest("li") ?? cell.closest("article")) as HTMLElement;
}

describe("Admin Utilizadores", () => {
  it("creates an account: errors under name and email, then the temporary password once", async () => {
    const user = userEvent.setup({ delay: null });
    render(<AdminUtilizadoresPage />);
    await rowOf("Rui Editor");

    await user.click(screen.getByRole("button", { name: "Novo utilizador" }));
    const modal = await screen.findByRole("dialog");
    const email = within(modal).getByLabelText(/^Email/);
    await user.type(email, "rui@clube");
    await user.click(within(modal).getByRole("button", { name: "Criar utilizador" }));

    const name = within(modal).getByLabelText(/^Nome/);
    expect(await within(modal).findByText("Indica o nome.")).toBeTruthy();
    expect(within(modal).getByText("Email inválido. Exemplo: nome@clube.pt.")).toBeTruthy();
    expect(name.getAttribute("aria-invalid")).toBe("true");
    expect(email.getAttribute("aria-invalid")).toBe("true");
    await waitFor(() => expect(document.activeElement).toBe(name));
    expect(writes()).toHaveLength(0);

    // Only roles of the actor's level or below (an ADMIN never offers Super Admin).
    const roles = within(within(modal).getByLabelText(/^Função/))
      .getAllByRole("option")
      .map((o) => (o as HTMLOptionElement).value);
    expect(roles).toContain("ADMIN");
    expect(roles).not.toContain("SUPER_ADMIN");

    await user.type(name, "Marta Lopes");
    await user.clear(email);
    await user.type(email, " Marta@Clube.PT ");
    await user.click(within(modal).getByRole("button", { name: "Criar utilizador" }));

    await waitFor(() => expect(writes()).toHaveLength(1));
    expect(JSON.parse(String(writes()[0]![1].body))).toMatchObject({ name: "Marta Lopes", email: "marta@clube.pt" });
    expect(await screen.findByText("Temp-Pass-123456")).toBeTruthy();
  });

  it("puts «email already used» from the API under the email field", async () => {
    const message = "Já existe um utilizador com este email.";
    postResult = () => {
      throw new ApiError(409, message, { message });
    };
    const user = userEvent.setup({ delay: null });
    render(<AdminUtilizadoresPage />);
    await rowOf("Rui Editor");
    await user.click(screen.getByRole("button", { name: "Novo utilizador" }));
    const modal = await screen.findByRole("dialog");
    await user.type(within(modal).getByLabelText(/^Nome/), "Rui Dois");
    await user.type(within(modal).getByLabelText(/^Email/), "rui@clube.pt");
    await user.click(within(modal).getByRole("button", { name: "Criar utilizador" }));

    expect(await within(modal).findByText(message)).toBeTruthy();
    expect(within(modal).getByLabelText(/^Email/).getAttribute("aria-invalid")).toBe("true");
  });

  it("edits, deactivates, resets the password and deletes a lower account; never your own", async () => {
    const user = userEvent.setup({ delay: null });
    render(<AdminUtilizadoresPage />);
    const row = await rowOf("Rui Editor");
    const mine = await rowOf("Pedro");
    expect((within(mine).getByRole("button", { name: "Eliminar" }) as HTMLButtonElement).disabled).toBe(true);

    await user.click(within(row).getByRole("button", { name: "Editar" }));
    const modal = await screen.findByRole("dialog");
    const name = within(modal).getByLabelText(/^Nome/);
    await user.clear(name);
    await user.type(name, "Rui Costa");
    await user.click(within(modal).getByRole("button", { name: "Guardar alterações" }));
    await waitFor(() =>
      expect(writes().some(([p, i]) => p === "/api/admin/users/u2" && i.method === "PATCH")).toBe(true),
    );

    await user.click(within(await rowOf("Rui Editor")).getByRole("button", { name: "Desativar" }));
    expect(dialog.confirm).toHaveBeenCalled();
    await waitFor(() =>
      expect(writes().some(([, i]) => i.body === JSON.stringify({ active: false }))).toBe(true),
    );

    await user.click(within(await rowOf("Rui Editor")).getByRole("button", { name: "Repor palavra-passe" }));
    expect(await screen.findByText("Nova-Pass-654321")).toBeTruthy();
    await user.click(screen.getAllByRole("button", { name: /Fechar|OK|Já guardei/i })[0]!);

    await user.click(within(await rowOf("Rui Editor")).getByRole("button", { name: "Eliminar" }));
    expect(dialog.confirmDanger).toHaveBeenCalled();
    await waitFor(() =>
      expect(writes().some(([p, i]) => p === "/api/admin/users/u2" && i.method === "DELETE")).toBe(true),
    );
  });
});
