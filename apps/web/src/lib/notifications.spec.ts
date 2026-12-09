import { describe, expect, it } from "vitest";
import {
  archivedRemovedNotice,
  audienceError,
  audienceSummary,
  defaultTemplateKey,
  historyAudienceLabel,
  historyTotalsLabel,
  insertAtCaret,
  messageErrors,
  nextStep,
  previousStep,
  templatesFor,
  visibleSteps,
  whatsappCountLabel,
  whatsappProgress,
} from "./notifications";

describe("archivedRemovedNotice", () => {
  it("is empty for zero, singular for one, plural otherwise", () => {
    expect(archivedRemovedNotice(0)).toBe("");
    expect(archivedRemovedNotice(1)).toBe("1 atleta arquivado foi retirado dos destinatários.");
    expect(archivedRemovedNotice(3)).toBe("3 atletas arquivados foram retirados dos destinatários.");
  });
});

describe("notification steps", () => {
  it("goes through the four steps for email / WhatsApp", () => {
    expect(visibleSteps("EMAIL")).toEqual([0, 1, 2, 3]);
    expect(nextStep(0, "EMAIL")).toBe(1);
    expect(nextStep(2, "WHATSAPP")).toBe(3);
    expect(nextStep(3, "WHATSAPP")).toBe(3);
    expect(previousStep(1, "EMAIL")).toBe(0);
    expect(previousStep(0, "EMAIL")).toBe(0);
  });

  it("skips «Destinatários» for the club group", () => {
    expect(visibleSteps("WHATSAPP_GROUP")).toEqual([0, 2, 3]);
    expect(nextStep(0, "WHATSAPP_GROUP")).toBe(2);
    expect(previousStep(2, "WHATSAPP_GROUP")).toBe(0);
  });
});

describe("templates", () => {
  it("offers only «Aviso geral» to the group", () => {
    expect(templatesFor("WHATSAPP_GROUP").map((t) => t.key)).toEqual(["general"]);
    expect(templatesFor("EMAIL").map((t) => t.key)).toContain("payment_reminder");
  });

  it("picks a template that fits the audience", () => {
    expect(defaultTemplateKey("EMAIL", "UNPAID")).toBe("payment_reminder");
    expect(defaultTemplateKey("WHATSAPP", "OVERDUE")).toBe("payment_overdue");
    expect(defaultTemplateKey("EMAIL", "ACTIVE_ATHLETES")).toBe("general");
    expect(defaultTemplateKey("WHATSAPP_GROUP", "UNPAID")).toBe("general");
  });
});

describe("validation", () => {
  it("asks for people / modalities and a valid period", () => {
    expect(audienceError({ type: "MEMBERS", memberIds: [] })).toBe("Escolhe pelo menos um atleta.");
    expect(audienceError({ type: "MODALITIES" })).toBe("Escolhe pelo menos uma modalidade.");
    expect(audienceError({ type: "UNPAID", period: "12/2026" })).toMatch(/Período inválido/);
    expect(audienceError({ type: "UNPAID", period: "2026-12" })).toBeNull();
    expect(audienceError({ type: "OVERDUE", period: "" })).toBeNull();
    expect(audienceError({ type: "MEMBERS", memberIds: ["a"] })).toBeNull();
  });

  it("requires the subject only for email", () => {
    expect(messageErrors({ channel: "EMAIL", subject: " ", body: "Olá" }).subject).toBe(
      "Indica o assunto do email.",
    );
    expect(messageErrors({ channel: "WHATSAPP", subject: "", body: "Olá" })).toEqual({});
    expect(messageErrors({ channel: "WHATSAPP", subject: "", body: "  " }).body).toBe("Escreve a mensagem.");
  });

  it("rejects per-athlete variables in the group (privacy)", () => {
    const errors = messageErrors({ channel: "WHATSAPP_GROUP", subject: "", body: "Olá {nome}, deves {valor_em_falta}" });
    expect(errors.body).toMatch(/\{nome\}, \{valor_em_falta\}/);
    expect(messageErrors({ channel: "WHATSAPP_GROUP", subject: "", body: "Treino cancelado. {clube}" })).toEqual({});
  });
});

describe("editor helpers", () => {
  it("inserts a variable at the caret or over the selection", () => {
    expect(insertAtCaret("Olá !", "{nome}", 4, 4)).toEqual({ text: "Olá {nome}!", caret: 10 });
    expect(insertAtCaret("Olá XX", "{nome}", 4, 6)).toEqual({ text: "Olá {nome}", caret: 10 });
    expect(insertAtCaret("Olá", "{clube}", null, null)).toEqual({ text: "Olá{clube}", caret: 10 });
  });

  it("counts characters with pt-PT plurals and warns on long WhatsApp text", () => {
    expect(whatsappCountLabel(1)).toBe("1 carácter");
    expect(whatsappCountLabel(12)).toBe("12 caracteres");
    expect(whatsappCountLabel(1200)).toMatch(/mensagem longa/);
  });
});

describe("WhatsApp list progress", () => {
  it("counts marked rows over the WhatsApp rows that have a phone", () => {
    const p = whatsappProgress([
      { channel: "WHATSAPP", status: "MARKED_SENT" },
      { channel: "WHATSAPP", status: "OPENED" },
      { channel: "WHATSAPP", status: "QUEUED" },
      { channel: "WHATSAPP", status: "SKIPPED" },
      { channel: "EMAIL", status: "SENT" },
    ]);
    expect(p).toEqual({ done: 1, total: 3, label: "1 de 3" });
  });
});

describe("labels", () => {
  it("sums up the audience in pt-PT", () => {
    expect(audienceSummary({ type: "MEMBERS", memberIds: ["a"] }, { members: [{ id: "a", fullName: "Ana" }] })).toBe(
      "Ana",
    );
    expect(audienceSummary({ type: "MEMBERS", memberIds: ["a", "b"] })).toBe("2 atletas escolhidos");
    expect(audienceSummary({ type: "UNPAID", period: "2026-12" })).toBe("Pagamento em falta em dezembro de 2026");
    expect(audienceSummary({ type: "OVERDUE" })).toBe("Em atraso (todos os períodos)");
    expect(audienceSummary({ type: "MODALITIES", modalityIds: ["x"] }, { modalities: ["Boxe"] })).toBe(
      "Modalidades: Boxe",
    );
  });

  it("describes history rows", () => {
    expect(historyAudienceLabel({ audienceType: "UNPAID", audienceParams: { period: "2026-12" } })).toBe(
      "Pagamento em falta (dezembro de 2026)",
    );
    expect(historyTotalsLabel({ channel: "EMAIL_AND_WHATSAPP", emailCount: 1, whatsappCount: 3, skippedCount: 2 })).toBe(
      "1 email · 3 WhatsApp · 2 sem contacto",
    );
    expect(historyTotalsLabel({ channel: "WHATSAPP_GROUP", emailCount: 0, whatsappCount: 0, skippedCount: 0 })).toBe(
      "1 mensagem para o grupo",
    );
  });
});
