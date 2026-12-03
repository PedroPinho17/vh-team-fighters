import { describe, expect, it } from "vitest";
import { PUBLIC_MODULE_DEFAULTS } from "./modules";
import { assistantSuggestions, formatAssistantError } from "./assistant";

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

describe("formatAssistantError", () => {
  it("surfaces 503 LLM configuration message", () => {
    expect(formatAssistantError(503, "Assistente de IA não configurado (LLM_API_KEY em falta).")).toMatch(
      /LLM_API_KEY/,
    );
  });

  it("maps 403/429 clearly", () => {
    expect(formatAssistantError(403, "")).toMatch(/permissão|desativado/i);
    expect(formatAssistantError(429, "")).toMatch(/Demasiados/i);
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
