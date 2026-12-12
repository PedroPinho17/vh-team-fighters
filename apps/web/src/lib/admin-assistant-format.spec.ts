/** @vitest-environment jsdom */

import { describe, expect, it, vi, beforeEach, afterEach } from "vitest";
import type { AssistantTable } from "./assistant";
import {
  ASSISTANT_SESSION_KEY,
  athleteHrefFromRow,
  assistantFollowUps,
  assistantStatusPill,
  buildAssistantCsv,
  deriveAssistantChart,
  deriveAssistantKpis,
  downloadAssistantCsv,
  formatAssistantCell,
  formatEuroAmount,
  localizeAssistantHeader,
  sanitizeCsvCell,
  visibleAssistantColumns,
} from "./admin-assistant-format";

const paymentTable: AssistantTable = {
  title: "Pagamentos 2026-03",
  columns: ["Nome", "N.º Sócio", "Estado", "Valor (€)"],
  rows: [
    {
      Nome: "Ana Silva",
      "N.º Sócio": "12",
      Estado: "PAID",
      "Valor (€)": "35,00",
      _registo: "mem-ana",
    },
    {
      Nome: "Bruno Costa",
      "N.º Sócio": "15",
      Estado: "PENDING",
      "Valor (€)": "40,00",
      _registo: "mem-bruno",
    },
    {
      Nome: "Carla Dias",
      "N.º Sócio": null,
      Estado: "OVERDUE",
      "Valor (€)": "30,00",
      _registo: "mem-carla",
    },
  ],
};

const revenueTable: AssistantTable = {
  title: "Receitas 2025-12 a 2026-02",
  columns: ["Mês", "Pagamentos", "Total (€)"],
  rows: [
    { Mês: "2025-12", Pagamentos: 10, "Total (€)": "350,00" },
    { Mês: "2026-01", Pagamentos: 12, "Total (€)": "420,50" },
    { Mês: "2026-02", Pagamentos: 8, "Total (€)": "280,00" },
  ],
};

describe("assistantStatusPill", () => {
  it("maps payment and member enums to pt-PT tones", () => {
    expect(assistantStatusPill("PAID")).toEqual({ text: "Pago", tone: "success" });
    expect(assistantStatusPill("PENDING")).toEqual({ text: "Pendente", tone: "warning" });
    expect(assistantStatusPill("OVERDUE")).toEqual({ text: "Em atraso", tone: "danger" });
    expect(assistantStatusPill("PARTIAL")).toEqual({ text: "Parcial", tone: "info" });
    expect(assistantStatusPill("CANCELLED")).toEqual({ text: "Anulado", tone: "muted" });
    expect(assistantStatusPill("ACTIVE")).toEqual({ text: "Ativo", tone: "success" });
    expect(assistantStatusPill("PAUSED")).toEqual({ text: "Em pausa", tone: "warning" });
    expect(assistantStatusPill("LEFT")).toEqual({ text: "Saiu", tone: "muted" });
    expect(assistantStatusPill("MONTHLY")).toEqual({ text: "Mensalidade", tone: "neutral" });
    expect(assistantStatusPill("REGISTRATION")).toEqual({ text: "Inscrição", tone: "neutral" });
    expect(assistantStatusPill("TRAINING")).toEqual({ text: "Mensalidade", tone: "neutral" });
    expect(assistantStatusPill("desconhecido")).toBeNull();
  });
});

describe("formatAssistantCell", () => {
  it("formats status pills, currency, dates and athlete links", () => {
    const row = paymentTable.rows[0]!;
    expect(formatAssistantCell("Estado", "PAID", row)).toEqual({
      kind: "pill",
      text: "Pago",
      tone: "success",
    });
    expect(formatAssistantCell("Valor (€)", "35,00", row)).toEqual({
      kind: "text",
      text: "35,00 €",
    });
    expect(formatAssistantCell("Vencimento", "2026-03-15", row)).toEqual({
      kind: "text",
      text: "15/03/2026",
    });
    expect(formatAssistantCell("Nome", "Ana Silva", row)).toEqual({
      kind: "link",
      text: "Ana Silva",
      href: "/admin/atletas?registo=mem-ana",
    });
    expect(formatAssistantCell("Em atraso", true, row)).toEqual({
      kind: "pill",
      text: "Sim",
      tone: "success",
    });
  });

  it("leaves plain text when there is no member id", () => {
    expect(formatAssistantCell("Nome", "Sem id", { Nome: "Sem id" })).toEqual({
      kind: "text",
      text: "Sem id",
    });
  });
});

describe("formatEuroAmount / localizeAssistantHeader", () => {
  it("formats euros in pt-PT and strips (€) from headers", () => {
    expect(formatEuroAmount(105)).toBe("105,00 €");
    expect(formatEuroAmount(35.5)).toBe("35,50 €");
    expect(localizeAssistantHeader("Valor (€)")).toBe("Valor");
  });
});

describe("visibleAssistantColumns / athleteHrefFromRow", () => {
  it("hides internal ids and builds athlete deep-links", () => {
    expect(visibleAssistantColumns(["Nome", "_registo", "Estado"])).toEqual(["Nome", "Estado"]);
    expect(athleteHrefFromRow({ _registo: "abc" })).toBe("/admin/atletas?registo=abc");
    expect(athleteHrefFromRow({ Nome: "X" })).toBeNull();
  });
});

describe("deriveAssistantKpis", () => {
  it("shows row count and euro totals", () => {
    const kpis = deriveAssistantKpis(paymentTable);
    expect(kpis[0]).toEqual({ label: "Registos", value: "3" });
    expect(kpis.some((k) => k.label === "Valor" && k.value === "105,00 €")).toBe(true);
  });
});

describe("deriveAssistantChart", () => {
  it("builds a bar chart for monthly revenue", () => {
    const chart = deriveAssistantChart(revenueTable);
    expect(chart).not.toBeNull();
    expect(chart!.unit).toBe("euro");
    expect(chart!.bars).toHaveLength(3);
    expect(chart!.bars[0]!.display).toBe("350,00 €");
  });

  it("builds a count chart for modality breakdowns", () => {
    const chart = deriveAssistantChart({
      title: "Modalidades",
      columns: ["Modalidade", "Atletas ativos"],
      rows: [
        { Modalidade: "Boxe", "Atletas ativos": 12 },
        { Modalidade: "Muay Thai", "Atletas ativos": 7 },
      ],
    });
    expect(chart?.unit).toBe("count");
    expect(chart?.bars.map((b) => b.value)).toEqual([12, 7]);
  });

  it("skips charts when there are too many rows", () => {
    const rows = Array.from({ length: 13 }, (_, i) => ({
      Mês: `2025-${String(i + 1).padStart(2, "0")}`,
      Pagamentos: i,
      "Total (€)": "10,00",
    }));
    expect(deriveAssistantChart({ title: "Receitas", columns: revenueTable.columns, rows })).toBeNull();
  });
});

describe("CSV export + formula-injection guard", () => {
  it("prefixes dangerous cells with a single quote", () => {
    expect(sanitizeCsvCell("=1+1")).toBe(`"'=1+1"`);
    expect(sanitizeCsvCell("+cmd")).toBe(`"'+cmd"`);
    expect(sanitizeCsvCell("-2")).toBe(`"'-2"`);
    expect(sanitizeCsvCell("@sum")).toBe(`"'@sum"`);
    expect(sanitizeCsvCell("\tTAB")).toBe(`"'\tTAB"`);
    expect(sanitizeCsvCell("Ana")).toBe(`"Ana"`);
    expect(sanitizeCsvCell('Diz "olá"')).toBe(`"Diz ""olá"""`);
    // Leading whitespace before a formula char is still a formula (shared csvSafeCell).
    expect(sanitizeCsvCell(" =cmd")).toBe(`"' =cmd"`);
    expect(sanitizeCsvCell("a\r\nb")).toBe(`"a\nb"`);
  });

  it("builds UTF-8 BOM CSV with localized values and semicolon separators", () => {
    const csv = buildAssistantCsv(paymentTable);
    expect(csv.startsWith("\uFEFF")).toBe(true);
    expect(csv).toContain('"Nome";"N.º Sócio";"Estado";"Valor"');
    expect(csv).toContain("Pago");
    expect(csv).toContain("Pendente");
    expect(csv).toContain("Em atraso");
    expect(csv).toContain("35,00 €");
    expect(csv).toContain('"12"');
    expect(csv).not.toContain("_registo");
    expect(csv).not.toContain("PAID");
  });

  it("guards formula cells inside exported rows", () => {
    const csv = buildAssistantCsv({
      title: "Teste",
      columns: ["Nome"],
      rows: [{ Nome: "=cmd|'/C calc'!A0" }],
    });
    expect(csv).toContain(`"'=cmd|'/C calc'!A0"`);
  });

  it("downloadAssistantCsv creates a BOM blob and triggers click", () => {
    const revoke = vi.fn();
    const createObjectURL = vi.fn(() => "blob:csv");
    vi.stubGlobal("URL", { createObjectURL, revokeObjectURL: revoke });
    const clickSpy = vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => {});

    downloadAssistantCsv(paymentTable, "Pagamentos março");

    expect(createObjectURL).toHaveBeenCalled();
    const firstCall = createObjectURL.mock.calls.at(0) as unknown as [Blob] | undefined;
    expect(firstCall?.[0]).toBeInstanceOf(Blob);
    expect(firstCall?.[0].type).toContain("text/csv");
    expect(clickSpy).toHaveBeenCalled();
    expect(revoke).toHaveBeenCalledWith("blob:csv");

    clickSpy.mockRestore();
    vi.unstubAllGlobals();
  });
});

describe("assistantFollowUps", () => {
  it("returns contextual chips for paid athletes and overdue topics", () => {
    const paid = assistantFollowUps({
      toolsUsed: ["listAthletesByPaymentStatus"],
      tables: [paymentTable],
      lastQuestion: "Quantos atletas pagaram este mês?",
    });
    expect(paid.length).toBeGreaterThanOrEqual(2);
    expect(paid.length).toBeLessThanOrEqual(3);
    expect(paid.join(" ")).toMatch(/atraso|receitas/i);
    expect(paid).not.toContain("Quantos atletas pagaram este mês?");

    const overdue = assistantFollowUps({
      toolsUsed: ["listOverdueMembers"],
      tables: [{ title: "Cobranças em atraso", columns: ["Nome"], rows: [] }],
    });
    expect(overdue.some((q) => /pagaram este mês/i.test(q))).toBe(true);
  });

  it("falls back to defaults when tools are unknown", () => {
    const chips = assistantFollowUps({ toolsUsed: [], tables: [] });
    expect(chips.length).toBeGreaterThanOrEqual(2);
  });
});

describe("ASSISTANT_SESSION_KEY", () => {
  beforeEach(() => {
    sessionStorage.clear();
  });
  afterEach(() => {
    sessionStorage.clear();
  });

  it("exposes a stable sessionStorage key", () => {
    expect(ASSISTANT_SESSION_KEY).toBe("vh-admin-assistente-v2");
    sessionStorage.setItem(ASSISTANT_SESSION_KEY, "[]");
    expect(sessionStorage.getItem(ASSISTANT_SESSION_KEY)).toBe("[]");
  });
});

describe("deriveSqlChart", () => {
  const base = { title: "T", sql: "SELECT 1" };

  it("uses the first text column and the first numeric column", async () => {
    const { deriveSqlChart } = await import("./admin-assistant-format");
    const chart = deriveSqlChart({
      ...base,
      columns: ["mes", "recebido_euros", "n"],
      rows: [
        { mes: "2026-10", recebido_euros: 1234.5, n: 3 },
        { mes: "2026-11", recebido_euros: 900, n: 2 },
        { mes: null, recebido_euros: -1, n: 1 },
      ],
    })!;
    expect(chart.unit).toBe("euro");
    expect(chart.bars.map((b) => b.label)).toEqual(["2026-10", "2026-11"]);
    const counts = deriveSqlChart({
      ...base,
      columns: ["nome_muito_comprido", "media"],
      rows: [
        { nome_muito_comprido: "Uma modalidade com nome comprido", media: 2.456 },
        { nome_muito_comprido: "B", media: null },
        { nome_muito_comprido: "C", media: 1 },
      ],
    })!;
    expect(counts.unit).toBe("count");
    expect(counts.bars[0]!.label.endsWith("…")).toBe(true);
    expect(counts.bars[0]!.display).toBe("2,46");
  });

  it("stays off without SQL, without a label or number, or with too few or too many rows", async () => {
    const { deriveSqlChart } = await import("./admin-assistant-format");
    const rows = [{ a: "x", b: 1 }, { a: "y", b: 2 }];
    expect(deriveSqlChart({ title: "T", columns: ["a", "b"], rows })).toBeNull();
    expect(deriveSqlChart({ ...base, columns: ["a", "b"], rows: rows.slice(0, 1) })).toBeNull();
    expect(deriveSqlChart({ ...base, columns: ["a", "b"], rows: Array.from({ length: 13 }, () => rows[0]!) })).toBeNull();
    expect(deriveSqlChart({ ...base, columns: ["b"], rows })).toBeNull();
    expect(deriveSqlChart({ ...base, columns: ["a"], rows })).toBeNull();
    expect(deriveSqlChart({ ...base, columns: ["a", "b"], rows: [{ a: "x", b: -1 }, { a: "y", b: 2 }] })).toBeNull();
  });
});
