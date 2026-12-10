import { describe, expect, it } from "vitest";
import {
  centsToEurosInput,
  defaultNotifyCopy,
  eurosToCents,
  formatExamPrice,
  GRADUACOES_TABS,
  OUTCOME_LABEL,
  promotionBannerText,
  rankDisplayName,
  selectAllMemberIds,
  SESSION_STATUS_LABEL,
} from "./graduacoes-admin";

describe("graduacoes-admin helpers", () => {
  it("exposes the three admin tabs in pt-PT", () => {
    expect(GRADUACOES_TABS.map((tab) => tab.label)).toEqual([
      "Atletas e graduações",
      "Convocatórias",
      "Escalas de cintos",
    ]);
  });

  it("labels session status and outcomes in plain pt-PT", () => {
    expect(SESSION_STATUS_LABEL.DRAFT).toBe("Rascunho");
    expect(SESSION_STATUS_LABEL.NOTIFIED).toBe("Notificada");
    expect(SESSION_STATUS_LABEL.COMPLETED).toBe("Concluída");
    expect(OUTCOME_LABEL.PASSED).toBe("Passou");
    expect(OUTCOME_LABEL.FAILED).toBe("Não passou");
    expect(OUTCOME_LABEL.ABSENT).toBe("Faltou");
  });

  it("shows «Sem graduação» when the athlete has no rank", () => {
    expect(rankDisplayName(null)).toBe("Sem graduação");
    expect(
      rankDisplayName({ id: "1", name: "Azul", colorHex: "#2563EB", sortOrder: 4 }),
    ).toBe("Azul");
  });

  it("formats exam price and converts euros ↔ cents", () => {
    expect(formatExamPrice(0)).toBe("Gratuito");
    expect(eurosToCents("12,50")).toBe(1250);
    expect(centsToEurosInput(1250)).toBe("12,50");
  });

  it("builds default notify copy with date, place and price", () => {
    const copy = defaultNotifyCopy({
      modalityName: "Kickboxing",
      examDate: "2026-05-10",
      examTime: "10:00",
      location: "Pavilhão",
      priceCents: 1500,
    });
    expect(copy.subject).toContain("Kickboxing");
    expect(copy.message).toContain("{nome}");
    expect(copy.message).toContain("{clube}");
    expect(copy.message).toContain("Pavilhão");
    expect(copy.message).toContain("2026-05-10");
  });

  it("selects every athlete id and builds the promotion banner", () => {
    expect(selectAllMemberIds([{ memberId: "a" }, { memberId: "b" }])).toEqual(["a", "b"]);
    expect(promotionBannerText([])).toContain("Nenhuma promoção");
    expect(
      promotionBannerText([{ memberName: "Ana", newRankName: "Amarelo" }]),
    ).toBe("Promovidos automaticamente: Ana → Amarelo.");
    expect(
      promotionBannerText([], ["Ana: graduação actual não foi revertida."]),
    ).toContain("Avisos:");
  });
});
