// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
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
    getPublicModules: async () => ({ ...actual.PUBLIC_MODULE_DEFAULTS, admin_assistant: true }),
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
  Element.prototype.scrollIntoView = vi.fn();
  useSession.mockReturnValue({ data: { user: { id: "u1", role: "ADMIN" } }, isPending: false });
});
afterEach(cleanup);

describe("Assistente interno", () => {
  it("renders answers as paragraphs and lists, with no lone leading dash and no raw HTML", async () => {
    adminFetch
      .mockResolvedValueOnce(reply("- Há **3** pagamentos em atraso."))
      .mockResolvedValueOnce(reply("Em atraso:\n- Atleta #1\n- Atleta #2\n\n<b>x</b>"));
    const { container } = render(<AdminAssistentePage />);
    await ask("Quem tem mensalidades em atraso?");
    await screen.findByText("3");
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
    expect(screen.getAllByText("Quem tem mensalidades em atraso?")).toHaveLength(1);

    fireEvent.click(screen.getByRole("button", { name: "Tentar outra vez" }));
    await screen.findByText("Há 3 em atraso.");
    expect(screen.queryByRole("alert")).toBeNull();
    expect(screen.getAllByText("Quem tem mensalidades em atraso?")).toHaveLength(1);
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
    const link = screen.getByRole("link", { name: "Que dados o assistente pode ler" });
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
});

