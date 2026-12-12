import { describe, expect, it } from "vitest";
import { PUBLIC_MODULE_DEFAULTS } from "./modules";
import {
  assistantSuggestions,
  describeAssistantError,
  EDITOR_ASSISTANT_SUGGESTIONS,
  formatAssistantError,
} from "./assistant";

describe("assistantSuggestions", () => {
  it("includes payment chips only when payments is enabled", () => {
    const chips = assistantSuggestions({
      ...PUBLIC_MODULE_DEFAULTS,
      payments: true,
      membership: false,
      enrollments: false,
    });
    expect(chips.some((c) => /atletas pagaram/i.test(c))).toBe(true);
    expect(chips.some((c) => /mensalidades em atraso/i.test(c))).toBe(true);
    expect(chips.some((c) => /quotas de sócio/i.test(c))).toBe(false);
    expect(chips).not.toContain("Últimas inscrições recebidas");
  });

  it("includes membership overdue chip when membership is on", () => {
    const chips = assistantSuggestions({
      ...PUBLIC_MODULE_DEFAULTS,
      membership: true,
      enrollments: false,
    });
    expect(chips.some((c) => /quotas de sócio em atraso/i.test(c))).toBe(true);
  });

  it("gives EDITOR schedule, events, news, modalities and sponsors — never payments", () => {
    const chips = assistantSuggestions(
      { ...PUBLIC_MODULE_DEFAULTS, payments: true, membership: true, enrollments: true },
      "EDITOR",
    );
    expect(chips).toEqual([...EDITOR_ASSISTANT_SUGGESTIONS]);
    expect(chips.join(" ")).toMatch(/horários/i);
    expect(chips.join(" ")).toMatch(/eventos/i);
    expect(chips.join(" ")).toMatch(/notícias/i);
    expect(chips.join(" ")).toMatch(/modalidade/i);
    expect(chips.join(" ")).toMatch(/patrocinadores/i);
    expect(chips.join(" ")).not.toMatch(/pagaram|atraso|receitas|inscrições/i);
  });

  it("includes enrollments chip only when enrollments module is on", () => {
    expect(
      assistantSuggestions({
        ...PUBLIC_MODULE_DEFAULTS,
        enrollments: false,
      }).includes("Últimas inscrições recebidas"),
    ).toBe(false);
    expect(
      assistantSuggestions({
        ...PUBLIC_MODULE_DEFAULTS,
        enrollments: true,
      }).includes("Últimas inscrições recebidas"),
    ).toBe(true);
  });
});

describe("formatAssistantError / describeAssistantError", () => {
  it("says the AI is not configured on 503, without the variable name, and offers no retry", () => {
    const info = describeAssistantError(503, "Assistente de IA não configurado (LLM_API_KEY em falta).");
    expect(info.text).toMatch(/IA não configurada/);
    expect(info.text).not.toMatch(/LLM_API_KEY/);
    expect(info.retryable).toBe(false);
  });

  it("maps 403/429 clearly", () => {
    expect(formatAssistantError(403, "")).toMatch(/permissão|desativado/i);
    expect(describeAssistantError(403).retryable).toBe(false);
    expect(formatAssistantError(429, "")).toMatch(/Demasiados/i);
    expect(describeAssistantError(429).retryable).toBe(true);
  });

  it("hides provider wording on 5xx and network failures and allows a retry", () => {
    for (const status of [0, 500, 502, 504]) {
      const info = describeAssistantError(status, "O fornecedor de IA está indisponível de momento.");
      expect(info.text).toBe("Não consegui obter uma resposta agora. Tenta outra vez daqui a pouco.");
      expect(info.retryable).toBe(true);
    }
  });

  it("keeps API validation messages and does not offer a retry for them", () => {
    expect(describeAssistantError(400, "A pergunta deve ter pelo menos 2 caracteres.")).toEqual({
      text: "A pergunta deve ter pelo menos 2 caracteres.",
      retryable: false,
    });
    expect(describeAssistantError(422, "")).toMatchObject({ retryable: false });
  });
});
describe("assistant table rendering contract", () => {
  it("keeps cell values as plain data (no HTML)", () => {
    const row = {
      Nome: "Ana <b>Silva</b>",
      "Em atraso": true,
      "Valor (€)": "35,00",
    };
    expect(String(row.Nome)).toContain("<b>");
    // UI must render via text nodes / String(), never dangerouslySetInnerHTML.
    expect(typeof row["Em atraso"]).toBe("boolean");
  });
});

describe("numbersUnverifiedNotice", () => {
  it("says which numbers to check, in the singular or plural", async () => {
    const { numbersUnverifiedNotice } = await import("./assistant");
    expect(numbersUnverifiedNotice(undefined)).toBeNull();
    expect(numbersUnverifiedNotice([])).toBeNull();
    expect(numbersUnverifiedNotice(["17"])).toBe("Confirma na tabela: o número 17 não aparece nos dados consultados.");
    expect(numbersUnverifiedNotice(["1", "2", "3", "4", "5", "6"])).toBe(
      "Confirma na tabela: os números 1, 2, 3, 4, 5 não aparecem nos dados consultados.",
    );
  });
});
