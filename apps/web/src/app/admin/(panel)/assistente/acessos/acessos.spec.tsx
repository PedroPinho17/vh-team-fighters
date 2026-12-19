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
const card = (name: string) => screen.getByTestId(`access-view-${name}`);
const columnsButton = (title: string) => screen.getByRole("button", { name: `Colunas de ${title}` });

/**
 * The page shows the views as soon as the map arrives and applies the saved choices (the draft)
 * in an effect right after. In between, every view looks switched off. Wait for the heading and
 * then for the draft (the atletas card counts «nome», saved as on in every scope these tests
 * open), so nothing acts on that in-between render.
 */
async function waitForLoadedDraft() {
  await screen.findByRole("heading", { name: "Atletas e sócios" });
  await waitFor(() => expect(within(card("atletas")).getByText("1/3 colunas")).toBeTruthy());
}

/** Opens a card's columns and waits until they are on screen. */
async function expand(title: string) {
  const button = columnsButton(title);
  fireEvent.click(button);
  await waitFor(() => expect(button.getAttribute("aria-expanded")).toBe("true"));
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
    expect(screen.getByText("Não aparece agora: o módulo correspondente está desligado.")).toBeTruthy();
    expect(screen.getByText("Palavras-passe das contas e os respetivos resumos cifrados")).toBeTruthy();
    expect(screen.getByText(/até 100 linhas \(no máximo 500\).*5 segundos/)).toBeTruthy();
    await expand("Atletas e sócios");
    expect(await screen.findByRole("table", { name: "Atletas e sócios." })).toBeTruthy();
    expect(within(card("atletas")).getByText("Dado pessoal")).toBeTruthy();
    expect((nifBox() as HTMLInputElement).checked).toBe(false);
  });

  it("starts with every card collapsed, each header showing title, name, columns on and the quick switch", async () => {
    adminFetch.mockResolvedValueOnce(makeMap());
    render(<AssistantAccessPage />);
    await waitForLoadedDraft();
    for (const [name, title, count] of [
      ["atletas", "Atletas e sócios", "1/3 colunas"],
      ["eventos", "Eventos do clube", "1/1 colunas"],
    ] as const) {
      const section = card(name);
      expect(within(section).getByRole("heading", { name: title })).toBeTruthy();
      expect(within(section).getByText(name)).toBeTruthy();
      expect(within(section).getByText(count)).toBeTruthy();
      const toggle = within(section).getByRole("button", { name: `Colunas de ${title}` });
      expect(toggle.getAttribute("aria-expanded")).toBe("false");
      const panel = document.getElementById(toggle.getAttribute("aria-controls")!)!;
      expect(panel.hidden).toBe(true);
      expect(within(section).getByRole("checkbox", { name: "Disponível para o assistente" })).toBeTruthy();
    }
    expect(screen.queryByRole("checkbox", { name: "nif" })).toBeNull();
    expect(screen.getByTestId("access-summary").textContent).toBe("1 de 2 tabelas ativas · 1 colunas ativas");
  });

  it("switches a table on from its header, without opening it, and the counter follows", async () => {
    adminFetch.mockResolvedValueOnce(makeMap());
    render(<AssistantAccessPage />);
    await waitForLoadedDraft();
    fireEvent.click(within(card("eventos")).getByRole("checkbox", { name: "Disponível para o assistente" }));
    await waitFor(() =>
      expect(screen.getByTestId("access-summary").textContent).toBe("2 de 2 tabelas ativas · 2 colunas ativas"),
    );
    expect(columnsButton("Eventos do clube").getAttribute("aria-expanded")).toBe("false");
    expect(screen.getByText("Há alterações por guardar.")).toBeTruthy();
  });

  it("expands and collapses one card, or all of them", async () => {
    adminFetch.mockResolvedValueOnce(makeMap());
    render(<AssistantAccessPage />);
    await waitForLoadedDraft();
    await expand("Atletas e sócios");
    expect(await screen.findByRole("checkbox", { name: "nif" })).toBeTruthy();
    fireEvent.click(columnsButton("Atletas e sócios"));
    await waitFor(() => expect(screen.queryByRole("checkbox", { name: "nif" })).toBeNull());

    fireEvent.click(screen.getByRole("button", { name: "Expandir todas" }));
    await waitFor(() => expect(columnsButton("Eventos do clube").getAttribute("aria-expanded")).toBe("true"));
    expect(columnsButton("Atletas e sócios").getAttribute("aria-expanded")).toBe("true");
    expect((screen.getByRole("button", { name: "Expandir todas" }) as HTMLButtonElement).disabled).toBe(true);
    fireEvent.click(screen.getByRole("button", { name: "Recolher todas" }));
    await waitFor(() => expect(columnsButton("Eventos do clube").getAttribute("aria-expanded")).toBe("false"));
    expect((screen.getByRole("button", { name: "Recolher todas" }) as HTMLButtonElement).disabled).toBe(true);
  });

  it("searches by title, technical name or column, and filters with counts", async () => {
    adminFetch.mockResolvedValueOnce(makeMap());
    render(<AssistantAccessPage />);
    await waitForLoadedDraft();
    const search = screen.getByLabelText("Procurar tabelas ou colunas");
    const pill = (label: string) => screen.getByRole("button", { name: new RegExp(`^${label}`) });
    expect(pill("Todas").textContent).toBe("Todas2");
    expect(pill("Ativas").textContent).toBe("Ativas1");
    expect(pill("Desativadas").textContent).toBe("Desativadas1");
    expect(pill("Com dados sensíveis").textContent).toBe("Com dados sensíveis1");
    expect(pill("Todas").getAttribute("aria-pressed")).toBe("true");

    // Column meaning, without accents.
    fireEvent.change(search, { target: { value: "CONTRIBUINTE" } });
    await waitFor(() => expect(screen.queryByTestId("access-view-eventos")).toBeNull());
    expect(card("atletas")).toBeTruthy();
    fireEvent.change(search, { target: { value: "titulo" } });
    await waitFor(() => expect(screen.queryByTestId("access-view-atletas")).toBeNull());
    expect(card("eventos")).toBeTruthy();
    fireEvent.change(search, { target: { value: "" } });

    fireEvent.click(pill("Desativadas"));
    await waitFor(() => expect(screen.queryByTestId("access-view-atletas")).toBeNull());
    expect(pill("Desativadas").getAttribute("aria-pressed")).toBe("true");
    expect(card("eventos")).toBeTruthy();
    fireEvent.click(pill("Com dados sensíveis"));
    await waitFor(() => expect(screen.queryByTestId("access-view-eventos")).toBeNull());
    expect(card("atletas")).toBeTruthy();
  });

  it("shows an empty state that clears the search and the filter", async () => {
    adminFetch.mockResolvedValueOnce(makeMap());
    render(<AssistantAccessPage />);
    await waitForLoadedDraft();
    fireEvent.click(screen.getByRole("button", { name: /^Ativas/ }));
    fireEvent.change(screen.getByLabelText("Procurar tabelas ou colunas"), { target: { value: "não existe" } });
    expect(await screen.findByText("Nenhuma tabela corresponde à pesquisa ou ao filtro.")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Limpar filtros" }));
    await waitFor(() => expect(card("eventos")).toBeTruthy());
    expect((screen.getByLabelText("Procurar tabelas ou colunas") as HTMLInputElement).value).toBe("");
    expect(screen.getByRole("button", { name: /^Todas/ }).getAttribute("aria-pressed")).toBe("true");
    await waitFor(() => expect(document.activeElement).toBe(screen.getByLabelText("Procurar tabelas ou colunas")));
  });

  it("asks for confirmation before switching on personal data, and saves it with the confirmation", async () => {
    adminFetch.mockResolvedValueOnce(makeMap());
    render(<AssistantAccessPage />);
    await waitForLoadedDraft();
    await expand("Atletas e sócios");

    fireEvent.click(await screen.findByRole("checkbox", { name: "nif" }));
    const dialog = await screen.findByRole("dialog");
    expect(dialog.textContent).toContain("serviço de inteligência artificial externo");
    expect(dialog.textContent).toContain("número de contribuinte");
    fireEvent.click(within(dialog).getByRole("button", { name: "Cancelar" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect((nifBox() as HTMLInputElement).checked).toBe(false);

    fireEvent.click(nifBox());
    fireEvent.click(within(await screen.findByRole("dialog")).getByRole("button", { name: "Ligar este dado" }));
    await waitFor(() => expect((nifBox() as HTMLInputElement).checked).toBe(true));
    expect(screen.getByText("Há alterações por guardar.")).toBeTruthy();
    expect(within(card("atletas")).getByText("Dados pessoais ligados")).toBeTruthy();
    expect(within(card("atletas")).getByText("2/3 colunas")).toBeTruthy();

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
    await expand("Atletas e sócios");
    const group = await screen.findByRole("group", { name: "Atalhos para colunas de atletas" });
    fireEvent.click(within(group).getByRole("button", { name: "Selecionar todas" }));
    await waitFor(() => expect((screen.getByRole("checkbox", { name: "estado" }) as HTMLInputElement).checked).toBe(true));
    expect((nifBox() as HTMLInputElement).checked).toBe(false);
    fireEvent.click(within(group).getByRole("button", { name: "Nenhuma" }));
    await waitFor(() => expect((screen.getByRole("checkbox", { name: "nome" }) as HTMLInputElement).checked).toBe(false));
    fireEvent.click(screen.getByRole("button", { name: "Desfazer alterações" }));
    await waitFor(() => expect((screen.getByRole("checkbox", { name: "nome" }) as HTMLInputElement).checked).toBe(true));
    expect((screen.getByRole("button", { name: "Guardar alterações" }) as HTMLButtonElement).disabled).toBe(true);
  });

  it("switching a whole view off and saving sends it switched off, without confirmation of personal data", async () => {
    adminFetch.mockResolvedValueOnce(makeMap());
    render(<AssistantAccessPage />);
    await waitForLoadedDraft();
    fireEvent.click(within(card("atletas")).getByRole("checkbox", { name: "Disponível para o assistente" }));
    fireEvent.click(await screen.findByRole("button", { name: "Guardar alterações" }));
    adminFetch.mockRejectedValueOnce(new ApiError(400, "A vista «x» não pode ser usada por este perfil."));
    fireEvent.click(within(await screen.findByRole("dialog")).getByRole("button", { name: "Confirmar" }));
    expect((await screen.findByRole("alert")).textContent).toContain("A vista «x» não pode ser usada");
    expect(JSON.parse(adminFetch.mock.calls[1]![1].body).confirmSensitive).toBe(false);
  });

  it("shows a generic message when saving fails on the server", async () => {
    adminFetch.mockResolvedValueOnce(makeMap());
    render(<AssistantAccessPage />);
    await waitForLoadedDraft();
    await expand("Atletas e sócios");
    fireEvent.click(await screen.findByRole("checkbox", { name: "estado" }));
    await waitFor(() => expect((screen.getByRole("checkbox", { name: "estado" }) as HTMLInputElement).checked).toBe(true));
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
    expect((within(card("atletas")).getByRole("checkbox", { name: "Disponível para o assistente" }) as HTMLInputElement).disabled).toBe(true);
    await expand("Atletas e sócios");
    expect((await screen.findByRole("checkbox", { name: "nif" }) as HTMLInputElement).disabled).toBe(true);
    expect(screen.queryByRole("button", { name: "Guardar alterações" })).toBeNull();
    expect(screen.queryByTestId("access-save-bar")).toBeNull();
    expect(screen.queryByRole("group", { name: /Atalhos/ })).toBeNull();
    // Searching and filtering still work for reading.
    fireEvent.change(screen.getByLabelText("Procurar tabelas ou colunas"), { target: { value: "eventos" } });
    await waitFor(() => expect(screen.queryByTestId("access-view-atletas")).toBeNull());
  });

  it("explains the public, member and no-access scopes", async () => {
    adminFetch.mockResolvedValueOnce(makeMap());
    render(<AssistantAccessPage />);
    await waitForLoadedDraft();
    fireEvent.click(screen.getByRole("button", { name: "Site público" }));
    expect(await screen.findByText(/só pode ler o que o site público já mostra/)).toBeTruthy();
    expect(screen.queryByText("Dado pessoal")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Membro" }));
    expect(await screen.findByText(/Os membros não usam o assistente/)).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Sem acesso" }));
    expect(await screen.findByText("Não há dados disponíveis para este perfil.")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Guardar alterações" })).toBeNull();
    expect(screen.queryByTestId("access-toolbar")).toBeNull();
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
    await waitForLoadedDraft();
  });

  it("waits for the session", async () => {
    useSession.mockReturnValue({ data: null, isPending: true } as never);
    render(<AssistantAccessPage />);
    expect(await screen.findByText("A carregar...")).toBeTruthy();
  });
});
