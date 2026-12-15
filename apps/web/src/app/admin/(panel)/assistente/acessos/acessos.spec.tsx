// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const adminFetch = vi.hoisted(() => vi.fn());
const useSession = vi.hoisted(() =>
  vi.fn(() => ({ data: { user: { id: "u1", role: "SUPER_ADMIN" } }, isPending: false })),
);

vi.mock("@/lib/auth-client", () => ({ authClient: { useSession } }));
vi.mock("@/lib/admin-api", () => {
  class ApiError extends Error {
    constructor(
      readonly status: number,
      message: string,
      readonly body: unknown = null,
    ) {
      super(message);
    }
  }
  return { adminFetch, ApiError };
});

import { ApiError } from "@/lib/admin-api";
import type { AssistantAccessMap } from "@/lib/assistant-access";
import AssistantAccessPage from "./page";

function makeMap(editable = true): AssistantAccessMap {
  const atletas = {
    name: "atletas",
    description: "Atletas e sócios.",
    enabled: true,
    modules: [],
    activeNow: true,
    columns: [
      { name: "nome", description: "nome completo", sensitive: false, enabled: true },
      { name: "estado", description: "estado da ficha", sensitive: false, enabled: false },
      { name: "nif", description: "número de contribuinte", sensitive: true, enabled: false },
    ],
  };
  const eventos = {
    name: "eventos",
    description: "Eventos do clube.",
    enabled: false,
    modules: ["events"],
    activeNow: false,
    columns: [{ name: "titulo", description: "título", sensitive: false, enabled: true }],
  };
  return {
    editable,
    scopes: [
      { key: "public", hasAccess: true, dbRole: "vh_assistant_public", schema: "assistant_public", views: [{ ...eventos, enabled: true, activeNow: true }] },
      { key: "SUPER_ADMIN", hasAccess: true, dbRole: "vh_assistant_admin", schema: "assistant_admin", views: [atletas, eventos] },
      { key: "ADMIN", hasAccess: true, dbRole: "vh_assistant_admin", schema: "assistant_admin", views: [atletas] },
      { key: "PRESIDENT", hasAccess: true, dbRole: "vh_assistant_admin", schema: "assistant_admin", views: [atletas] },
      { key: "EDITOR", hasAccess: false, dbRole: "vh_assistant_editor", schema: "assistant_admin", views: [eventos] },
      { key: "NONE", hasAccess: false, dbRole: null, schema: null, views: [] },
    ],
    alwaysBlocked: ["Palavras-passe das contas e os respetivos resumos cifrados"],
    limits: { defaultRows: 100, maxRows: 500, timeoutSeconds: 5 },
  };
}

beforeEach(() => {
  adminFetch.mockReset();
  useSession.mockReturnValue({ data: { user: { id: "u1", role: "SUPER_ADMIN" } }, isPending: false });
});
afterEach(cleanup);

const nifBox = () => screen.getByRole("checkbox", { name: "nif" });

/**
 * The page shows the views as soon as the map arrives and applies the saved choices (the draft)
 * in an effect right after. In between, every view looks switched off: no shortcuts group and
 * disabled column checkboxes. Wait for the heading and then for the draft («nome» is saved as
 * on in every scope these tests open), so nothing acts on that in-between render.
 */
async function waitForLoadedDraft() {
  await screen.findByRole("heading", { name: "Atletas e sócios" });
  await waitFor(() =>
    expect((screen.getByRole("checkbox", { name: "nome" }) as HTMLInputElement).checked).toBe(true),
  );
}

describe("Acessos do assistente", () => {
  it("shows every scope, the columns with personal data marked, what is never available and the limits", async () => {
    adminFetch.mockResolvedValueOnce(makeMap());
    render(<AssistantAccessPage />);
    expect(screen.getByRole("status").textContent).toContain("A carregar");
    await waitForLoadedDraft();
    expect(adminFetch).toHaveBeenCalledWith("/api/admin/assistant/access");
    for (const label of ["Site público", "Super administrador", "Administrador", "Presidente", "Membro", "Sem acesso"]) {
      expect(screen.getByRole("button", { name: label })).toBeTruthy();
    }
    expect(screen.getByRole("button", { name: "Super administrador" }).getAttribute("aria-pressed")).toBe("true");
    expect(screen.getByText("Dado pessoal")).toBeTruthy();
    expect(screen.getByRole("table", { name: "Atletas e sócios." })).toBeTruthy();
    expect(screen.getByText("Não aparece agora: o módulo correspondente está desligado.")).toBeTruthy();
    expect(screen.getByText("Palavras-passe das contas e os respetivos resumos cifrados")).toBeTruthy();
    expect(screen.getByText(/até 100 linhas \(no máximo 500\).*5 segundos/)).toBeTruthy();
    expect((nifBox() as HTMLInputElement).checked).toBe(false);
  });

  it("asks for confirmation before switching on personal data, and saves it with the confirmation", async () => {
    adminFetch.mockResolvedValueOnce(makeMap());
    render(<AssistantAccessPage />);
    await waitForLoadedDraft();

    fireEvent.click(nifBox());
    const dialog = await screen.findByRole("dialog");
    expect(dialog.textContent).toContain("serviço de inteligência artificial externo");
    expect(dialog.textContent).toContain("número de contribuinte");
    fireEvent.click(within(dialog).getByRole("button", { name: "Cancelar" }));
    expect((nifBox() as HTMLInputElement).checked).toBe(false);

    fireEvent.click(nifBox());
    fireEvent.click(within(await screen.findByRole("dialog")).getByRole("button", { name: "Ligar este dado" }));
    expect((nifBox() as HTMLInputElement).checked).toBe(true);
    expect(screen.getByText("Há alterações por guardar.")).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: "Guardar alterações" }));
    const confirm = await screen.findByRole("dialog");
    expect(confirm.textContent).toContain("Guardar os acessos de «Super administrador»?");
    expect(confirm.textContent).toContain("atletas.nif");

    const saved = makeMap();
    saved.scopes[1]!.views[0]!.columns[2]!.enabled = true;
    adminFetch.mockResolvedValueOnce(saved);
    fireEvent.click(within(confirm).getByRole("button", { name: "Confirmar" }));
    await screen.findByText("Alterações guardadas.");
    const [path, init] = adminFetch.mock.calls[1]!;
    expect(path).toBe("/api/admin/assistant/access/SUPER_ADMIN");
    expect(init.method).toBe("PUT");
    expect(JSON.parse(init.body)).toEqual({
      views: [
        { name: "atletas", enabled: true, columns: ["nome", "nif"] },
        { name: "eventos", enabled: false, columns: ["titulo"] },
      ],
      confirmSensitive: true,
    });
  });

  it("«Selecionar todas» never switches on personal data; undo restores what is saved", async () => {
    adminFetch.mockResolvedValueOnce(makeMap());
    render(<AssistantAccessPage />);
    await waitForLoadedDraft();
    const group = await screen.findByRole("group", { name: "Atalhos para colunas de atletas" });
    fireEvent.click(within(group).getByRole("button", { name: "Selecionar todas" }));
    expect((screen.getByRole("checkbox", { name: "estado" }) as HTMLInputElement).checked).toBe(true);
    expect((nifBox() as HTMLInputElement).checked).toBe(false);
    fireEvent.click(within(group).getByRole("button", { name: "Nenhuma" }));
    expect((screen.getByRole("checkbox", { name: "nome" }) as HTMLInputElement).checked).toBe(false);
    fireEvent.click(screen.getByRole("button", { name: "Desfazer alterações" }));
    expect((screen.getByRole("checkbox", { name: "nome" }) as HTMLInputElement).checked).toBe(true);
    expect((screen.getByRole("button", { name: "Guardar alterações" }) as HTMLButtonElement).disabled).toBe(true);
  });

  it("switching a whole view off and saving sends it switched off, without confirmation of personal data", async () => {
    adminFetch.mockResolvedValueOnce(makeMap());
    render(<AssistantAccessPage />);
    await waitForLoadedDraft();
    fireEvent.click(screen.getAllByRole("checkbox", { name: "Disponível para o assistente" })[0]!);
    fireEvent.click(screen.getByRole("button", { name: "Guardar alterações" }));
    adminFetch.mockRejectedValueOnce(new ApiError(400, "A vista «x» não pode ser usada por este perfil."));
    fireEvent.click(within(await screen.findByRole("dialog")).getByRole("button", { name: "Confirmar" }));
    expect((await screen.findByRole("alert")).textContent).toContain("A vista «x» não pode ser usada");
    expect(JSON.parse(adminFetch.mock.calls[1]![1].body).confirmSensitive).toBe(false);
  });

  it("shows a generic message when saving fails on the server", async () => {
    adminFetch.mockResolvedValueOnce(makeMap());
    render(<AssistantAccessPage />);
    await waitForLoadedDraft();
    fireEvent.click(screen.getByRole("checkbox", { name: "estado" }));
    fireEvent.click(screen.getByRole("button", { name: "Guardar alterações" }));
    adminFetch.mockRejectedValueOnce(new ApiError(500, "Internal"));
    fireEvent.click(within(await screen.findByRole("dialog")).getByRole("button", { name: "Confirmar" }));
    expect((await screen.findByRole("alert")).textContent).toBe("Não foi possível guardar. Tenta outra vez.");
  });

  it("is read-only for an administrator", async () => {
    useSession.mockReturnValue({ data: { user: { id: "u2", role: "ADMIN" } }, isPending: false });
    adminFetch.mockResolvedValueOnce(makeMap(false));
    render(<AssistantAccessPage />);
    await waitForLoadedDraft();
    expect(screen.getByText(/Só o Super administrador pode alterar/)).toBeTruthy();
    expect((nifBox() as HTMLInputElement).disabled).toBe(true);
    expect(screen.queryByRole("button", { name: "Guardar alterações" })).toBeNull();
    expect(screen.queryByRole("group", { name: /Atalhos/ })).toBeNull();
  });

  it("explains the public, member and no-access scopes", async () => {
    adminFetch.mockResolvedValueOnce(makeMap());
    render(<AssistantAccessPage />);
    await waitForLoadedDraft();
    fireEvent.click(screen.getByRole("button", { name: "Site público" }));
    expect(screen.getByText(/só pode ler o que o site público já mostra/)).toBeTruthy();
    expect(screen.queryByText("Dado pessoal")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Membro" }));
    expect(screen.getByText(/Os membros não usam o assistente/)).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Sem acesso" }));
    expect(screen.getByText("Não há dados disponíveis para este perfil.")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Guardar alterações" })).toBeNull();
  });

  it.each(["EDITOR", "NONE"])("%s cannot see the page and nothing is requested", async (role) => {
    useSession.mockReturnValue({ data: { user: { id: "u3", role } }, isPending: false });
    render(<AssistantAccessPage />);
    expect(await screen.findByText("Não tens permissão para ver os acessos do assistente.")).toBeTruthy();
    expect(adminFetch).not.toHaveBeenCalled();
  });

  it("shows a no-permission message when the server refuses", async () => {
    adminFetch.mockRejectedValueOnce(new ApiError(403, "Forbidden"));
    render(<AssistantAccessPage />);
    expect(await screen.findByText("Não tens permissão para ver os acessos do assistente.")).toBeTruthy();
  });

  it("shows an error with a retry when loading fails", async () => {
    adminFetch.mockRejectedValueOnce(new Error("offline")).mockResolvedValueOnce(makeMap());
    render(<AssistantAccessPage />);
    const alert = await screen.findByRole("alert");
    expect(alert.textContent).toContain("Não foi possível carregar os acessos.");
    fireEvent.click(within(alert).getByRole("button", { name: "Tentar outra vez" }));
    await waitFor(() => expect(screen.getByRole("heading", { name: "Atletas e sócios" })).toBeTruthy());
  });

  it("waits for the session", () => {
    useSession.mockReturnValue({ data: null, isPending: true } as never);
    render(<AssistantAccessPage />);
    expect(screen.getByText("A carregar...")).toBeTruthy();
  });
});
