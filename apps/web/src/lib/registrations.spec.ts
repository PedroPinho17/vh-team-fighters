import { describe, expect, it } from "vitest";
import {
  REGISTRATION_STATUS_LABEL,
  REGISTRATION_TABS,
  bulkLegacyConfirmText,
  bulkLegacyResultText,
  canMarkLegacy,
  canUndoLegacy,
  lisbonToday,
  registrationBadgeDescription,
  registrationBadgeText,
  registrationCards,
  registrationExportFilename,
  registrationExportPath,
  registrationListQuery,
  toggleAllSelection,
  toggleSelection,
} from "./registrations";

describe("registration labels", () => {
  it("uses the five pt-PT states", () => {
    expect(Object.values(REGISTRATION_STATUS_LABEL)).toEqual([
      "Paga",
      "Por pagar",
      "Anterior à app",
      "Isenta",
      "Sem registo",
    ]);
    expect(REGISTRATION_TABS.map((t) => t.id)).toEqual(["all", "owed", "paid", "legacy", "exempt", "none"]);
  });

  it("shows the amount owed in the badge and explains every state", () => {
    expect(registrationBadgeText("OWED", 2500)).toMatch(/Por pagar · 25,00\s*€/);
    expect(registrationBadgeText("LEGACY")).toBe("Anterior à app");
    expect(registrationBadgeDescription("OWED", 1500)).toMatch(/Inscrição por pagar: faltam 15,00\s*€/);
    expect(registrationBadgeDescription("LEGACY")).toMatch(/não é cobrada/);
    expect(registrationBadgeDescription("EXEMPT", 0, "Filho de treinador")).toBe("Inscrição isenta: Filho de treinador");
    expect(registrationBadgeDescription("NONE")).toBe("Sem registo de inscrição");
  });
});

describe("row actions", () => {
  it("marks as anterior à app only when no money was received", () => {
    expect(canMarkLegacy("OWED", 2500, 2500)).toBe(true);
    expect(canMarkLegacy("OWED", 1500, 2500)).toBe(false);
    expect(canMarkLegacy("NONE", 0, 0)).toBe(true);
    expect(canMarkLegacy("EXEMPT", 0, 0)).toBe(true);
    expect(canMarkLegacy("PAID", 0, 2500)).toBe(false);
    expect(canMarkLegacy("LEGACY", 0, 0)).toBe(false);
    expect(canUndoLegacy("LEGACY")).toBe(true);
    expect(canUndoLegacy("EXEMPT")).toBe(false);
  });
});

describe("queries and exports", () => {
  it("keeps the current tab and filters in the list and export URLs", () => {
    const input = { status: "owed" as const, modalityId: "boxe", memberStatus: "ACTIVE" as const, search: " ana ", page: 2, limit: 50 };
    expect(registrationListQuery(input)).toBe("status=owed&modalityId=boxe&memberStatus=ACTIVE&search=ana&page=2&limit=50");
    expect(registrationExportPath("pdf", input)).toBe(
      "/api/admin/registrations/export.pdf?status=owed&modalityId=boxe&memberStatus=ACTIVE&search=ana",
    );
    expect(registrationExportPath("csv", { status: "all" })).toBe("/api/admin/registrations/export.csv?status=all");
  });

  it("names files like inscritos-por-pagar-2026-12-08.pdf", () => {
    expect(registrationExportFilename("owed", "pdf", "2026-12-08")).toBe("inscritos-por-pagar-2026-12-08.pdf");
    expect(registrationExportFilename("legacy", "csv", "2026-12-08")).toBe("inscritos-anteriores-a-app-2026-12-08.csv");
    expect(lisbonToday(new Date("2026-12-08T23:30:00Z"))).toBe("2026-12-08");
    expect(lisbonToday(new Date("2026-07-08T23:30:00Z"))).toBe("2026-07-09");
  });
});

describe("summary cards", () => {
  it("Total, Pagas, Por pagar (with €), Anteriores à app, Isentas", () => {
    const cards = registrationCards({ total: 9, paid: 3, owed: 2, owedCents: 4000, legacy: 3, exempt: 1, none: 0 });
    expect(cards.map((c) => [c.label, c.value])).toEqual([
      ["Total", "9"],
      ["Pagas", "3"],
      ["Por pagar", "2"],
      ["Anteriores à app", "3"],
      ["Isentas", "1"],
    ]);
    expect(cards[2].detail).toMatch(/40,00\s*€/);
    expect(registrationCards(null)[0].value).toBe("0");
  });
});

describe("bulk «anteriores à app»", () => {
  it("warns that no payment is recorded", () => {
    expect(bulkLegacyConfirmText(3)).toMatch(/^Marcar 3 atletas como «Anterior à app»\?/);
    expect(bulkLegacyConfirmText(1)).toMatch(/não é registado nenhum pagamento/);
  });

  it("reports changed and skipped with the reason", () => {
    const text = bulkLegacyResultText({
      changed: [
        { memberId: "a", fullName: "Ana" },
        { memberId: "b", fullName: "Bruno" },
      ],
      skipped: [{ memberId: "c", fullName: "Carla", reason: "A inscrição já tem pagamentos registados." }],
    });
    expect(text.summary).toBe("2 atletas marcados como anteriores à app, 1 ignorado.");
    expect(text.skipped).toEqual(["Carla: A inscrição já tem pagamentos registados."]);
  });

  it("selects rows one by one or the whole page", () => {
    const one = toggleSelection(new Set(), "a");
    expect([...one]).toEqual(["a"]);
    expect([...toggleSelection(one, "a")]).toEqual([]);
    const all = toggleAllSelection(new Set(["a"]), ["a", "b"]);
    expect([...all].sort()).toEqual(["a", "b"]);
    expect([...toggleAllSelection(all, ["a", "b"])]).toEqual([]);
  });
});
