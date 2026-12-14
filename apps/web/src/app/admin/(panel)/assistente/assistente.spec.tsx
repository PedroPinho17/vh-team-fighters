// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const adminFetch = vi.hoisted(() => vi.fn());
const useSession = vi.hoisted(() => vi.fn(() => ({ data: { user: { id: "u1", role: "ADMIN" } }, isPending: false })));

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
vi.mock("@/lib/modules", async () => {
  const actual = await vi.importActual<typeof import("@/lib/modules")>("@/lib/modules");
  return {
    ...actual,
    getPublicModules: async () => ({
      ...actual.PUBLIC_MODULE_DEFAULTS,
      admin_assistant: true,
      payments: true,
      membership: true,
      enrollments: true,
    }),
  };
});

import { ApiError } from "@/lib/admin-api";
import AdminAssistentePage from "./page";

const reply = (answer: string) => ({ answer, toolsUsed: ["listOverdueMembers"], tables: [], generatedAt: "2026-12-11T10:00:00Z" });

async function ask(question: string) {
  const box = await screen.findByLabelText("Pergunta");
  fireEvent.change(box, { target: { value: question } });
  fireEvent.click(screen.getByRole("button", { name: "Perguntar" }));
}

beforeEach(() => {
  adminFetch.mockReset();
  sessionStorage.clear();
  localStorage.clear();
  Element.prototype.scrollIntoView = vi.fn();
  useSession.mockReturnValue({ data: { user: { id: "u1", role: "ADMIN" } }, isPending: false });
});
afterEach(cleanup);

describe("Assistente interno", () => {
  it("renders answers as paragraphs and lists, with no lone leading dash and no raw HTML", async () => {
    adminFetch
      .mockResolvedValueOnce(reply("- Há **3** pagamentos em atraso."))
      .mockResolvedValueOnce(reply("Em atraso:\n- Atleta #1\n- Atleta #2\n\n<b>x</b>"));
    render(<AdminAssistentePage />);
    await ask("Quem tem mensalidades em atraso?");
    await screen.findByText("3");
    const container = screen.getByTestId("assistant-messages");
    expect(container.querySelector("ul")).toBeNull();
    expect(container.textContent).not.toContain("- Há");

    await ask("E os nomes?");
    await screen.findByText("Atleta #2");
    expect(container.querySelectorAll("ul li")).toHaveLength(2);
    expect(container.querySelector("b")).toBeNull();
    expect(container.textContent).toContain("<b>x</b>");
  });

  it("shows a friendly alert and resends the same question without duplicating the bubble", async () => {
    adminFetch
      .mockRejectedValueOnce(new ApiError(502, "O fornecedor de IA está indisponível de momento.", { code: "LLM_UPSTREAM" }))
      .mockResolvedValueOnce(reply("Há 3 em atraso."));
    render(<AdminAssistentePage />);
    await ask("Quem tem mensalidades em atraso?");

    const alert = await screen.findByRole("alert");
    expect(alert.textContent).toContain("Não consegui obter uma resposta agora. Tenta outra vez daqui a pouco.");
    expect(alert.textContent).not.toMatch(/fornecedor/i);
    expect(within(screen.getByTestId("assistant-messages")).getAllByText("Quem tem mensalidades em atraso?")).toHaveLength(1);

    fireEvent.click(screen.getByRole("button", { name: "Tentar outra vez" }));
    await screen.findByText("Há 3 em atraso.");
    expect(screen.queryByRole("alert")).toBeNull();
    expect(within(screen.getByTestId("assistant-messages")).getAllByText("Quem tem mensalidades em atraso?")).toHaveLength(1);
    expect(adminFetch).toHaveBeenCalledTimes(2);
    expect(JSON.parse(adminFetch.mock.calls[1][1].body)).toEqual({ question: "Quem tem mensalidades em atraso?" });
  });

  it("keeps what is typed in the composer while retrying", async () => {
    adminFetch.mockRejectedValueOnce(new TypeError("Failed to fetch")).mockResolvedValueOnce(reply("Feito."));
    render(<AdminAssistentePage />);
    await ask("Primeira pergunta");
    await screen.findByRole("alert");
    fireEvent.change(screen.getByLabelText("Pergunta"), { target: { value: "rascunho novo" } });
    fireEvent.click(screen.getByRole("button", { name: "Tentar outra vez" }));
    await screen.findByText("Feito.");
    expect((screen.getByLabelText("Pergunta") as HTMLTextAreaElement).value).toBe("rascunho novo");
  });

  it("explains too many requests and a missing AI key, the latter without a retry button", async () => {
    adminFetch.mockRejectedValueOnce(new ApiError(429, "x", { code: "RATE_LIMITED" }));
    render(<AdminAssistentePage />);
    await ask("Quantos atletas?");
    expect((await screen.findByRole("alert")).textContent).toContain("Demasiados pedidos");
    expect(screen.getByRole("button", { name: "Tentar outra vez" })).toBeTruthy();

    cleanup();
    sessionStorage.clear();
    adminFetch.mockRejectedValueOnce(new ApiError(503, "Assistente de IA não configurado (LLM_API_KEY em falta)."));
    render(<AdminAssistentePage />);
    await ask("Quantos atletas?");
    const alert = await screen.findByRole("alert");
    expect(alert.textContent).toContain("IA não configurada");
    expect(alert.textContent).not.toContain("LLM_API_KEY");
    expect(screen.queryByRole("button", { name: "Tentar outra vez" })).toBeNull();
  });

  it("shows validation messages from the API without a retry button", async () => {
    adminFetch.mockRejectedValueOnce(new ApiError(400, "Não há módulos de dados ativos para o assistente."));
    render(<AdminAssistentePage />);
    await ask("Quantos atletas?");
    await waitFor(() => expect(screen.getByRole("alert").textContent).toContain("Não há módulos de dados ativos"));
    expect(screen.queryByRole("button", { name: "Tentar outra vez" })).toBeNull();
  });

  it("warns when the answer has numbers that are not in the data, and points to the access page", async () => {
    adminFetch.mockResolvedValueOnce({ ...reply("São 42 atletas e 17 inscritos."), numbersUnverified: ["17"] });
    render(<AdminAssistentePage />);
    await ask("Quantos atletas?");
    expect(await screen.findByText("Confirma na tabela: o número 17 não aparece nos dados consultados.")).toBeTruthy();
    const link = screen.getByRole("link", { name: "O que pode ler" });
    expect(link.getAttribute("href")).toBe("/admin/assistente/acessos");
  });

  it("shows a too short question under the box (aria-invalid) without sending it", async () => {
    render(<AdminAssistentePage />);
    await ask("x");
    const error = await screen.findByText("A pergunta deve ter pelo menos 2 caracteres.");
    const box = screen.getByLabelText("Pergunta");
    expect(box.getAttribute("aria-invalid")).toBe("true");
    expect(box.getAttribute("aria-describedby")?.split(" ")).toContain(error.id);
    expect(document.activeElement).toBe(box);
    expect(adminFetch).not.toHaveBeenCalled();

    fireEvent.change(box, { target: { value: "xy" } });
    expect(screen.queryByText("A pergunta deve ter pelo menos 2 caracteres.")).toBeNull();
    expect(box.getAttribute("aria-invalid")).toBeNull();
  });
  it("renders the summary in bold, the table with its header, and «Como cheguei» with the query", async () => {
    adminFetch.mockResolvedValueOnce({
      answer: "**3 atletas** têm mensalidades em atraso, num total de **140,00 €**.",
      toolsUsed: ["listOverdueMembers"],
      tables: [
        {
          title: "Mensalidades em atraso",
          columns: ["atleta", "em_falta"],
          rows: [
            { atleta: "Atleta exemplo 1", em_falta: "Mensalidade · dez 2026" },
            { atleta: "Atleta exemplo 2", em_falta: "Mensalidade · dez 2026" },
          ],
          sql: "SELECT atleta, em_falta FROM cobrancas_em_atraso",
        },
      ],
      generatedAt: "2026-12-11T10:00:00Z",
    });
    render(<AdminAssistentePage />);
    await ask("Quem tem mensalidades em atraso?");
    const strong = await screen.findByText("3 atletas");
    expect(strong.tagName).toBe("STRONG");
    const table = screen.getByRole("table");
    expect(within(table).getAllByRole("columnheader").length).toBeGreaterThanOrEqual(2);
    expect(within(table).getByText("Atleta exemplo 2")).toBeTruthy();
    const details = screen.getByText(/Como cheguei a esta resposta · 1 consulta de leitura/).closest("details")!;
    expect(details.textContent).toContain("Cobranças em atraso");
    expect(details.textContent).toContain("SELECT atleta, em_falta FROM cobrancas_em_atraso");
  });

  it("offers actions that only navigate or download, never changing data", async () => {
    adminFetch.mockResolvedValueOnce({
      answer: "**2 atletas** em atraso.",
      toolsUsed: ["listOverdueMembers"],
      tables: [{ title: "Em atraso", columns: ["atleta"], rows: [{ atleta: "Atleta #1" }, { atleta: "Atleta #2" }] }],
      generatedAt: "2026-12-11T10:00:00Z",
    });
    const createObjectURL = vi.fn(() => "blob:x");
    const revokeObjectURL = vi.fn();
    Object.assign(URL, { createObjectURL, revokeObjectURL });
    const click = vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => undefined);
    render(<AdminAssistentePage />);
    await ask("Quem tem mensalidades em atraso?");
    const actions = await screen.findByTestId("assistant-actions");
    expect(within(actions).getByRole("link", { name: "Abrir em Pagamentos" }).getAttribute("href")).toBe(
      "/admin/pagamentos?atraso=1",
    );
    expect(within(actions).getByRole("link", { name: "Preparar lembrete por email" }).getAttribute("href")).toBe(
      "/admin/emails/payment_overdue",
    );
    fireEvent.click(within(actions).getByRole("button", { name: "Exportar CSV" }));
    expect(createObjectURL).toHaveBeenCalled();
    // Only the question went to the API: no action sends or saves anything.
    expect(adminFetch).toHaveBeenCalledTimes(1);
    expect(adminFetch.mock.calls[0][0]).toBe("/api/admin/assistant/query");
    click.mockRestore();
  });

  it("groups the suggestions by theme and keeps the recent conversations (questions only)", async () => {
    adminFetch.mockResolvedValueOnce(reply("**12 atletas** pagaram."));
    render(<AdminAssistentePage />);
    const panel = await screen.findByRole("complementary", { name: "Sugestões e conversas recentes" });
    expect(within(panel).getByRole("heading", { name: "Pagamentos" })).toBeTruthy();
    expect(within(panel).getByText("Ainda sem conversas neste dispositivo.")).toBeTruthy();

    fireEvent.click(within(panel).getByRole("button", { name: "Quantos atletas pagaram este mês?" }));
    await screen.findByText("12 atletas");
    const recentList = () => within(panel).getByRole("list", { name: "Conversas recentes" });
    const recent = within(recentList()).getByRole("button", { name: "Quantos atletas pagaram este mês?" });
    expect(recent.getAttribute("aria-current")).toBe("true");
    const stored = JSON.parse(localStorage.getItem("vh-admin-assistant-recent:u1") ?? "[]");
    expect(stored).toHaveLength(1);
    expect(JSON.stringify(stored)).not.toContain("12 atletas");

    fireEvent.click(screen.getByRole("button", { name: "+ Nova conversa" }));
    expect(screen.queryByText("12 atletas")).toBeNull();
    const again = within(recentList()).getByRole("button", { name: "Quantos atletas pagaram este mês?" });
    expect(again.getAttribute("aria-current")).toBeNull();
    expect((again as HTMLButtonElement).disabled).toBe(false);
  });

  it("counts the characters typed out of 500", async () => {
    render(<AdminAssistentePage />);
    const box = await screen.findByLabelText("Pergunta");
    expect(screen.getByText("0/500")).toBeTruthy();
    fireEvent.change(box, { target: { value: "Olá" } });
    expect(screen.getByText("3/500")).toBeTruthy();
  });
});
