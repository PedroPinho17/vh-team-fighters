/** @vitest-environment jsdom */

import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { defaultEmailContent } from "@vh/shared";

const { adminFetch, confirm, confirmDanger, push } = vi.hoisted(() => ({
  adminFetch: vi.fn(),
  confirm: vi.fn(),
  confirmDanger: vi.fn(),
  push: vi.fn(),
}));

vi.mock("next/navigation", () => ({
  useParams: () => ({ key: "password_reset" }),
  useRouter: () => ({ push, replace: vi.fn() }),
}));
vi.mock("@/lib/auth-client", () => ({
  authClient: { useSession: () => ({ data: { user: { role: "ADMIN", email: "eu@vhteamfighters.pt" } }, isPending: false }) },
}));
vi.mock("@/lib/admin-api", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/admin-api")>()),
  adminFetch: (...args: unknown[]) => adminFetch(...args),
}));
vi.mock("@/lib/admin-dialog", () => ({
  confirm: (...a: unknown[]) => confirm(...a),
  confirmDanger: (...a: unknown[]) => confirmDanger(...a),
  toastSuccess: vi.fn(),
}));

import { ApiError } from "@/lib/admin-api";
import Page from "../../app/admin/(panel)/emails/[key]/page";

const DETAIL = (customised: boolean) => ({
  key: "password_reset",
  group: "account",
  label: "Repor palavra-passe",
  description: "Enviado quando…",
  optional: false,
  customised,
  enabled: true,
  updatedAt: customised ? "2026-12-08T22:00:00Z" : null,
  updatedBy: customised ? "Marta" : null,
  variables: [
    { key: "nome", label: "Nome", link: false },
    { key: "link", label: "Ligação", link: true },
  ],
  required: ["link"],
  content: defaultEmailContent("password_reset"),
  defaults: defaultEmailContent("password_reset"),
});

const PREVIEW = { subject: "Repor palavra-passe — VH Team Fighters", preheader: "", html: "<p>x</p>", text: "x", errors: [] };

function routes(customised = true) {
  adminFetch.mockImplementation(async (path: string, init?: RequestInit) => {
    if (path.endsWith("/preview")) return PREVIEW;
    if (path.endsWith("/test")) return { sentTo: "eu@vhteamfighters.pt" };
    if (init?.method === "DELETE") return DETAIL(false);
    if (init?.method === "PUT") return DETAIL(true);
    return DETAIL(customised);
  });
}

beforeEach(() => {
  vi.clearAllMocks();
  routes();
});
afterEach(() => cleanup());

describe("/admin/emails/[key]", () => {
  it("shows the editor, the preview and «Personalizado» with the last edit", async () => {
    render(<Page />);
    expect(await screen.findByRole("heading", { name: "Repor palavra-passe" })).toBeTruthy();
    expect(screen.getByText(/Editado a 08\/12\/2026, 22:00 por Marta/)).toBeTruthy();
    await screen.findByTitle("Pré-visualização do email");
    expect(screen.queryByLabelText("Enviar este email")).toBeNull(); // account email: cannot be disabled
  });

  it("«Repor original» asks for confirmation and only resets when confirmed", async () => {
    render(<Page />);
    const reset = await screen.findByRole("button", { name: "Repor original" });
    confirmDanger.mockResolvedValueOnce(false);
    fireEvent.click(reset);
    await waitFor(() => expect(confirmDanger).toHaveBeenCalledTimes(1));
    expect(confirmDanger.mock.calls[0][0]).toMatchObject({ confirmText: "Repor original" });
    expect(adminFetch.mock.calls.some((c) => c[1]?.method === "DELETE")).toBe(false);

    confirmDanger.mockResolvedValueOnce(true);
    fireEvent.click(reset);
    await waitFor(() => expect(adminFetch.mock.calls.some((c) => c[1]?.method === "DELETE")).toBe(true));
    await waitFor(() => expect(screen.getByRole("button", { name: "Repor original" })).toHaveProperty("disabled", true));
  });

  it("warns before leaving with unsaved changes (browser and «Todos os emails»)", async () => {
    const add = vi.spyOn(window, "addEventListener");
    render(<Page />);
    const subject = (await screen.findByLabelText(/Assunto/)) as HTMLInputElement;
    expect(add.mock.calls.some((c) => c[0] === "beforeunload")).toBe(false);
    fireEvent.change(subject, { target: { value: "Novo assunto" } });
    await waitFor(() => expect(add.mock.calls.some((c) => c[0] === "beforeunload")).toBe(true));
    expect(screen.getByRole("button", { name: "Guardar" })).toHaveProperty("disabled", false);

    confirm.mockResolvedValueOnce(false);
    fireEvent.click(screen.getByRole("button", { name: "← Todos os emails" }));
    await waitFor(() => expect(confirm).toHaveBeenCalledWith({ text: "Tens alterações por guardar. Continuar e perdê-las?" }));
    expect(push).not.toHaveBeenCalled();
    add.mockRestore();
  });

  it("«Enviar teste para mim» sends the draft and says where it went", async () => {
    render(<Page />);
    fireEvent.change(await screen.findByLabelText(/Assunto/), { target: { value: "Teste {nome}" } });
    fireEvent.click(screen.getByRole("button", { name: "Enviar teste para mim" }));
    expect(await screen.findByText(/Email de teste enviado para eu@vhteamfighters\.pt, com «\[TESTE\]» no assunto/)).toBeTruthy();
    const call = adminFetch.mock.calls.find((c) => String(c[0]).endsWith("/test"));
    expect(JSON.parse(String(call?.[1].body)).content.subject).toBe("Teste {nome}");
    expect(JSON.parse(String(call?.[1].body))).not.toHaveProperty("to");
  });

  it("shows the API's pt-PT errors when saving fails", async () => {
    adminFetch.mockImplementation(async (path: string, init?: RequestInit) => {
      if (path.endsWith("/preview")) return PREVIEW;
      if (init?.method === "PUT") {
        throw new ApiError(400, "Este email precisa da variável {link}.", {
          message: "Este email precisa da variável {link}.",
          errors: ["Este email precisa da variável {link}."],
        });
      }
      return DETAIL(false);
    });
    render(<Page />);
    fireEvent.change(await screen.findByLabelText(/Assunto/), { target: { value: "Outro" } });
    fireEvent.click(screen.getByRole("button", { name: "Guardar" }));
    const alert = await screen.findByText("Não foi possível guardar:");
    expect(alert.parentElement?.textContent).toContain("Este email precisa da variável {link}.");
  });
});
