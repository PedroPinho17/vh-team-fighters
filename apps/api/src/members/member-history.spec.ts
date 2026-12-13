import { describe, expect, it } from "vitest";
import {
  ChargeStatus,
  MemberStatus,
  PaymentMethod,
  ChargeKind,
  ReminderSendStatus,
  ReminderType,
} from "@vh/database";
import {
  HISTORY_DEFAULT_LIMIT,
  HISTORY_MAX_LIMIT,
  type HistorySources,
  buildMemberHistory,
  parseHistoryLimit,
} from "./member-history";

const d = (iso: string) => new Date(iso);

function sources(overrides: Partial<HistorySources> = {}): HistorySources {
  return {
    member: {
      id: "m1",
      isAthlete: true,
      isMember: false,
      joinedAt: "2026-01-10",
      createdAt: d("2026-01-10T09:00:00Z"),
      enrollmentId: null,
    },
    charges: [],
    payments: [],
    reminders: [],
    audits: [],
    planNames: new Map([
      ["plan-t", "Mensalidade Adultos"],
      ["plan-t2", "Mensalidade Juvenis"],
    ]),
    ...overrides,
  };
}

const charge = {
  id: "c1",
  planId: "plan-t",
  kind: ChargeKind.MONTHLY,
  period: "2026-02",
  amountCents: 3000,
  dueDate: "2026-02-08",
  status: ChargeStatus.PAID,
  waivedReason: null,
  createdAt: d("2026-02-01T08:00:00Z"),
  updatedAt: d("2026-02-05T10:00:00Z"),
};

describe("parseHistoryLimit", () => {
  it.each([
    [undefined, HISTORY_DEFAULT_LIMIT],
    ["", HISTORY_DEFAULT_LIMIT],
    ["abc", HISTORY_DEFAULT_LIMIT],
    ["0", HISTORY_DEFAULT_LIMIT],
    ["-5", HISTORY_DEFAULT_LIMIT],
    ["20", 20],
    ["999", HISTORY_MAX_LIMIT],
    [50, 50],
  ])("%j → %i", (raw, expected) => {
    expect(parseHistoryLimit(raw)).toBe(expected);
  });
});

describe("buildMemberHistory", () => {
  it("only registration when there is nothing else", () => {
    const items = buildMemberHistory(sources(), 100);
    expect(items).toEqual([
      expect.objectContaining({
        type: "REGISTERED",
        title: "Registo como atleta",
        detail: "Data de entrada: 10/01/2026",
        timestamp: "2026-01-10T09:00:00.000Z",
      }),
    ]);
  });

  it("back-dated joining date is used as the registration time", () => {
    const items = buildMemberHistory(
      sources({
        member: { ...sources().member, joinedAt: "2025-09-01", createdAt: d("2026-01-10T09:00:00Z") },
      }),
      100,
    );
    expect(items[0].timestamp).toBe("2025-09-01T00:00:00.000Z");
  });

  it("merges every source newest first with pt-PT titles and euro amounts", () => {
    const items = buildMemberHistory(
      sources({
        charges: [charge],
        payments: [
          {
            id: "p1",
            chargeId: "c1",
            amountCents: 3000,
            method: PaymentMethod.MBWAY,
            paidAt: d("2026-02-05T10:00:00Z"),
            reference: "MB123",
          },
        ],
        reminders: [
          {
            id: "r1",
            chargeId: "c1",
            type: ReminderType.RECEIPT,
            status: ReminderSendStatus.SENT,
            sentAt: d("2026-02-05T10:01:00Z"),
          },
          {
            id: "r0",
            chargeId: "c1",
            type: ReminderType.BEFORE_DUE,
            status: ReminderSendStatus.FAILED,
            sentAt: d("2026-02-03T07:00:00Z"),
          },
        ],
        audits: [
          {
            id: "a1",
            action: "MEMBER_UPDATED",
            entityType: "Member",
            entityId: "m1",
            actorRole: "ADMIN",
            metadata: {
              fields: ["status", "phone"],
              statusFrom: MemberStatus.ACTIVE,
              statusTo: MemberStatus.PAUSED,
            },
            createdAt: d("2026-03-01T12:00:00Z"),
          },
          {
            id: "a2",
            action: "MEMBER_UPDATED",
            entityType: "Member",
            entityId: "m1",
            actorRole: "ADMIN",
            metadata: {
              fields: ["trainingPlanId"],
              trainingPlanFrom: "plan-t",
              trainingPlanTo: "plan-t2",
            },
            createdAt: d("2026-02-20T12:00:00Z"),
          },
        ],
      }),
      100,
    );

    expect(items.map((i) => i.type)).toEqual([
      "STATUS_CHANGE",
      "UPDATED",
      "REMINDER",
      "PAYMENT",
      "REMINDER",
      "CHARGE",
      "REGISTERED",
    ]);
    const [status, plan, receipt, payment, failed, chargeEntry] = items;
    expect(status.title).toBe("Estado alterado: Ativo → Em pausa");
    expect(status.detail).toBe("Campos alterados: Telefone");
    expect(plan.title).toBe("Plano alterado");
    expect(plan.detail).toBe("Plano de treino: Mensalidade Adultos → Mensalidade Juvenis");
    expect(receipt.title).toBe("Recibo enviado por email");
    expect(payment).toMatchObject({
      title: "Pagamento recebido (MB Way)",
      detail: "Mensalidade Adultos (2026-02) · Ref.: MB123",
      amountCents: 3000,
    });
    expect(failed.title).toBe("Falha no envio do lembrete de pagamento");
    expect(chargeEntry).toMatchObject({
      title: "Cobrança emitida: Mensalidade Adultos (2026-02)",
      detail: "Vence a 08/02/2026 · Estado atual: Pago",
      amountCents: 3000,
    });
  });

  it("voided payments, audited waives and conversions", () => {
    const waived = { ...charge, id: "c2", status: ChargeStatus.WAIVED, waivedReason: "Lesão" };
    const items = buildMemberHistory(
      sources({
        member: { ...sources().member, enrollmentId: "e1" },
        charges: [charge, waived],
        audits: [
          {
            id: "a3",
            action: "PAYMENT_VOIDED",
            entityType: "Payment",
            entityId: "p9",
            actorRole: "ADMIN",
            metadata: { chargeId: "c1", memberId: "m1", amountCents: 1500, method: "CASH" },
            createdAt: d("2026-02-06T09:00:00Z"),
          },
          {
            id: "a4",
            action: "CHARGE_WAIVED",
            entityType: "Charge",
            entityId: "c2",
            actorRole: "ADMIN",
            metadata: { waivedReason: "Lesão" },
            createdAt: d("2026-02-07T09:00:00Z"),
          },
          {
            id: "a5",
            action: "ENROLLMENT_CONVERTED",
            entityType: "Member",
            entityId: "m1",
            actorRole: "ADMIN",
            metadata: { enrollmentId: "e1" },
            createdAt: d("2026-01-10T09:00:00Z"),
          },
        ],
      }),
      100,
    );
    const voided = items.find((i) => i.type === "PAYMENT_VOIDED");
    expect(voided).toMatchObject({ title: "Pagamento anulado (Dinheiro)", amountCents: 1500 });
    const waives = items.filter((i) => i.type === "WAIVED");
    // The audited waive replaces the fallback built from the charge row.
    expect(waives).toHaveLength(1);
    expect(waives[0]).toMatchObject({ detail: "Motivo: Lesão", amountCents: 3000 });
    // One conversion entry (from the audit, not a synthesised duplicate).
    expect(items.filter((i) => i.type === "CONVERTED")).toHaveLength(1);
  });

  it("describes the RGPD actions without personal data", () => {
    const a = (id: string, action: string, metadata: Record<string, unknown>) => ({
      id,
      action,
      entityType: "Member",
      entityId: "m1",
      actorRole: "ADMIN",
      metadata,
      createdAt: d(`2026-04-0${id.slice(1)}T09:00:00Z`),
    });
    const items = buildMemberHistory(
      sources({
        audits: [
          a("a1", "MEMBER_PUBLICATION_CONSENT_GRANTED", { role: "GUARDIAN" }),
          a("a2", "MEMBER_PUBLICATION_CONSENT_GRANTED", { role: "SELF" }),
          a("a3", "MEMBER_PUBLICATION_CONSENT_REVOKED", { role: null }),
          a("a4", "MEMBER_GDPR_EXPORT", { format: "csv" }),
          a("a5", "MEMBER_GDPR_EXPORT", { format: "json" }),
          a("a6", "MEMBER_ANONYMISED", { charges: 1 }),
        ],
      }),
      100,
    );
    const byId = (id: string) => items.find((i) => i.id === `audit:${id}`);
    expect(byId("a1")).toMatchObject({ title: "Autorização de publicação registada", detail: "Dada pelo encarregado de educação." });
    expect(byId("a2")?.detail).toBe("Dada pelo próprio atleta.");
    expect(byId("a3")?.title).toBe("Autorização de publicação retirada");
    expect(byId("a4")?.detail).toBe("Ficheiro CSV.");
    expect(byId("a5")?.detail).toBe("Ficheiro JSON.");
    expect(byId("a6")?.title).toBe("Atleta anonimizado (RGPD)");
  });

  it("describes «anterior à app» and its undo in plain words", () => {
    const items = buildMemberHistory(
      sources({
        audits: [
          {
            id: "a7",
            action: "CHARGE_WAIVED",
            entityType: "Charge",
            entityId: "c9",
            actorRole: "ADMIN",
            metadata: { waiverReason: "LEGACY", legacyMarked: true },
            createdAt: d("2026-03-01T09:00:00Z"),
          },
          {
            id: "a8",
            action: "REGISTRATION_LEGACY_UNDONE",
            entityType: "Charge",
            entityId: "c9",
            actorRole: "ADMIN",
            metadata: { after: { status: "PENDING", amountCents: 2500 } },
            createdAt: d("2026-03-02T09:00:00Z"),
          },
        ],
      }),
      100,
    );
    expect(items.find((i) => i.id === "audit:a7")).toMatchObject({
      type: "WAIVED",
      title: "Inscrição marcada como anterior à app",
      detail: "Não é cobrada nem conta como receita.",
    });
    expect(items.find((i) => i.id === "audit:a8")).toMatchObject({
      type: "CHARGE",
      title: "Inscrição deixou de ser anterior à app",
      amountCents: 2500,
    });
  });

  it("synthesises the conversion when it predates audit logging", () => {
    const items = buildMemberHistory(
      sources({ member: { ...sources().member, enrollmentId: "e1" } }),
      100,
    );
    expect(items.map((i) => i.type).sort()).toEqual(["CONVERTED", "REGISTERED"]);
  });

  it("never exposes emails, transport errors or actor ids", () => {
    const items = buildMemberHistory(
      sources({
        charges: [charge],
        reminders: [
          {
            id: "r1",
            chargeId: "c1",
            type: ReminderType.OVERDUE,
            status: ReminderSendStatus.FAILED,
            sentAt: d("2026-02-10T07:00:00Z"),
            // Extra columns a careless query might load must not leak through.
            ...({ recipientEmail: "ana@example.com", errorMessage: "535 auth failed pass=x" } as object),
          },
        ],
        audits: [
          {
            id: "a1",
            action: "MEMBER_UPDATED",
            entityType: "Member",
            entityId: "m1",
            actorRole: "ADMIN",
            metadata: { fields: ["email"], actorUserId: "user-secret-id" },
            createdAt: d("2026-02-11T07:00:00Z"),
          },
        ],
      }),
      100,
    );
    const json = JSON.stringify(items);
    expect(json).not.toMatch(/ana@example\.com|535|pass=|user-secret-id/);
  });

  it("ignores unrelated audit actions and respects the limit", () => {
    const many = Array.from({ length: 30 }, (_, i) => ({
      ...charge,
      id: `c${i}`,
      createdAt: d(`2026-02-01T08:${String(i).padStart(2, "0")}:00Z`),
    }));
    const items = buildMemberHistory(
      sources({
        charges: many,
        audits: [
          {
            id: "x",
            action: "CHARGES_GENERATED",
            entityType: "Charge",
            entityId: null,
            actorRole: "ADMIN",
            metadata: null,
            createdAt: d("2026-09-01T00:00:00Z"),
          },
        ],
      }),
      10,
    );
    expect(items).toHaveLength(10);
    expect(items[0].id).toBe("charge:c29");
    expect(items.some((i) => i.id === "audit:x")).toBe(false);
  });
});
