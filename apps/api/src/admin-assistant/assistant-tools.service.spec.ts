import { beforeEach, describe, expect, it, vi } from "vitest";
import { ForbiddenException } from "@nestjs/common";
import { ChargeKind, PlanKind, UserRole } from "@vh/database";
import { AssistantToolsService, SPONSORS_MODULE_OFF } from "./assistant-tools.service";
import { buildAssistantTools, EDITOR_TOOL_NAMES, FINANCIAL_TOOL_NAMES } from "./assistant-tool-defs";
import { collectForbiddenPiiKeys } from "./pii";
import { TOOL_ROW_CAP } from "./assistant.types";

function mockQb(result: unknown) {
  const qb: Record<string, unknown> = {};
  const chain = [
    "select",
    "addSelect",
    "leftJoinAndSelect",
    "leftJoin",
    "innerJoin",
    "where",
    "andWhere",
    "setParameter",
    "orderBy",
    "addOrderBy",
    "groupBy",
    "addGroupBy",
    "take",
    "skip",
  ];
  for (const m of chain) qb[m] = vi.fn().mockReturnValue(qb);
  qb.getMany = vi.fn().mockResolvedValue(Array.isArray(result) ? result : []);
  qb.getCount = vi.fn().mockResolvedValue(typeof result === "number" ? result : 0);
  qb.getRawOne = vi.fn().mockResolvedValue(result && !Array.isArray(result) ? result : {});
  qb.getRawMany = vi.fn().mockResolvedValue(Array.isArray(result) ? result : []);
  return qb;
}

describe("buildAssistantTools", () => {
  it("omits listRecentEnrollments when enrollments is off", () => {
    const tools = buildAssistantTools({
      payments: true,
      membership: false,
      enrollments: false,
      sponsors: true,
    });
    expect(tools.map((t) => t.function.name)).not.toContain("listRecentEnrollments");
    expect(tools.map((t) => t.function.name)).toContain("getPaymentSummary");
    const kindEnum = (
      tools.find((t) => t.function.name === "getPaymentSummary")?.function.parameters as {
        properties: { kind: { enum: string[] } };
      }
    ).properties.kind.enum;
    expect(kindEnum).toEqual(["TRAINING"]);
  });

  it("includes enrollments tool and both kinds when all modules on", () => {
    const tools = buildAssistantTools({
      payments: true,
      membership: true,
      enrollments: true,
      sponsors: true,
    });
    expect(tools.map((t) => t.function.name)).toContain("listRecentEnrollments");
    const kindEnum = (
      tools.find((t) => t.function.name === "listUnpaidMembers")?.function.parameters as {
        properties: { kind: { enum: string[] } };
      }
    ).properties.kind.enum;
    expect(kindEnum).toEqual(["TRAINING", "MEMBERSHIP"]);
  });
});

describe("sponsors module flag", () => {
  const all = { payments: true, membership: true, enrollments: true, sponsors: true };

  it("offers sponsor tools only while the sponsors module is on", () => {
    const names = (flags: typeof all, role: string) =>
      buildAssistantTools(flags, role).map((t) => t.function.name);
    expect(names(all, UserRole.ADMIN)).toContain("listSponsorsSummary");
    expect(names(all, UserRole.EDITOR)).toContain("listPublicSponsors");
    const off = { ...all, sponsors: false };
    for (const role of [UserRole.SUPER_ADMIN, UserRole.ADMIN, UserRole.EDITOR]) {
      expect(names(off, role)).not.toContain("listSponsorsSummary");
      expect(names(off, role)).not.toContain("listPublicSponsors");
    }
    // Other tools are unaffected.
    expect(names(off, UserRole.ADMIN)).toContain("getPaymentSummary");
    expect(names(off, UserRole.EDITOR)).toContain("listTrainingSchedule");
  });
});

describe("AssistantToolsService", () => {
  const modules = { isEnabled: vi.fn() };
  const charges = { createQueryBuilder: vi.fn(), find: vi.fn() };
  const members = { createQueryBuilder: vi.fn(), count: vi.fn(), find: vi.fn() };
  const payments = { createQueryBuilder: vi.fn() };
  const plans = { find: vi.fn() };
  const enrollments = { createQueryBuilder: vi.fn() };
  const repo = () => ({
    createQueryBuilder: vi.fn(),
    find: vi.fn().mockResolvedValue([]),
    count: vi.fn().mockResolvedValue(0),
    findOneBy: vi.fn(),
  });
  const modalities = repo();
  const memberModalities = repo();
  const events = repo();
  const posts = repo();
  const gallery = repo();
  const faq = repo();
  const slots = repo();
  const sponsors = repo();
  const registrations = { list: vi.fn() };
  const automation = { getSettings: vi.fn() };
  const notificationsRepo = repo();
  const emailTemplatesRepo = repo();

  let service: AssistantToolsService;

  beforeEach(() => {
    vi.clearAllMocks();
    modules.isEnabled.mockImplementation(async (key: string) =>
      key === "payments" || key === "membership" || key === "enrollments" || key === "sponsors",
    );
    service = new AssistantToolsService(
      charges as never,
      members as never,
      payments as never,
      plans as never,
      enrollments as never,
      modalities as never,
      memberModalities as never,
      events as never,
      posts as never,
      gallery as never,
      faq as never,
      slots as never,
      sponsors as never,
      modules as never,
      registrations as never,
      automation as never,
      notificationsRepo as never,
      emailTemplatesRepo as never,
    );
  });

  describe("listEmailTemplates", () => {
    it("lists every email with its state, read-only, admins only", async () => {
      emailTemplatesRepo.find.mockResolvedValue([
        { key: "payment_overdue", enabled: false, updatedAt: new Date("2026-12-08T10:00:00Z"), subject: "Segredo {nome}" },
      ]);
      const out = await service.execute("listEmailTemplates", {}, "ADMIN");
      const items = (out.forLlm as { items: Array<Record<string, unknown>> }).items;
      expect(items).toHaveLength(11);
      expect(items.find((i) => i.template === "Código de acesso por email")).toMatchObject({ group: "Conta", state: "Original", enabled: true });
      expect(items.find((i) => i.template === "Pagamento em atraso")).toMatchObject({
        group: "Pagamentos",
        state: "Personalizado",
        enabled: false,
        updated: "2026-12-08",
      });
      expect(items.find((i) => i.template === "Repor palavra-passe")).toMatchObject({ state: "Original", enabled: true });
      expect(JSON.stringify(out)).not.toContain("Segredo");
      await expect(service.execute("listEmailTemplates", {}, "EDITOR")).rejects.toThrow();
      const editorNames = buildAssistantTools({ payments: true, membership: true, enrollments: true, sponsors: true }, "EDITOR").map((t) => t.function.name);
      expect(editorNames).not.toContain("listEmailTemplates");
      const adminNames = buildAssistantTools({ payments: false, membership: false, enrollments: false, sponsors: false }, "ADMIN").map((t) => t.function.name);
      expect(adminNames).toContain("listEmailTemplates");
      expect(adminNames.filter((n) => /email/i.test(n))).toEqual(["listEmailTemplates"]);
    });
  });

  describe("listRecentNotifications", () => {
    it("is read-only, offered only to admins with a billing module, and carries no names or contacts", async () => {
      notificationsRepo.find.mockResolvedValue([
        {
          id: "n1",
          createdAt: new Date("2026-12-08T10:30:00Z"),
          channel: "EMAIL_AND_WHATSAPP",
          audienceType: "UNPAID",
          audienceParams: { period: "2026-12" },
          templateKey: "payment_reminder",
          subject: "Lembrete",
          bodyTemplate: "Olá {nome}",
          emailCount: 4,
          whatsappCount: 3,
          skippedCount: 1,
        },
      ]);
      const out = await service.execute("listRecentNotifications", { limit: 50 }, "ADMIN");
      expect(notificationsRepo.find).toHaveBeenCalledWith(expect.objectContaining({ take: 20 }));
      expect(out.forLlm).toMatchObject({
        count: 1,
        items: [{ channel: "Email e WhatsApp", audience: "Pagamento em falta", period: "2026-12", template: "Lembrete de pagamento", emails: 4, whatsapp: 3, skipped: 1 }],
      });
      expect(JSON.stringify(out)).not.toContain("Olá");
      await expect(service.execute("listRecentNotifications", {}, "EDITOR")).rejects.toThrow();
      const names = buildAssistantTools({ payments: false, membership: false, enrollments: true, sponsors: false }, "ADMIN").map((t) => t.function.name);
      expect(names).not.toContain("listRecentNotifications");
    });

    it("no tool can send anything", () => {
      const names = buildAssistantTools({ payments: true, membership: true, enrollments: true, sponsors: true }, "SUPER_ADMIN").map((t) => t.function.name);
      expect(names).toContain("listRecentNotifications");
      expect(names.filter((n) => /send|enviar|notify|create|remind/i.test(n))).toEqual([]);
    });
  });

  const kindsParam = (qb: Record<string, unknown>) =>
    [...(qb.where as ReturnType<typeof vi.fn>).mock.calls, ...(qb.andWhere as ReturnType<typeof vi.fn>).mock.calls]
      .map((c) => (c[1] as { kinds?: string[] } | undefined)?.kinds)
      .find(Boolean);

  it("queries charges by ChargeKind: TRAINING means registration + monthly, never the PlanKind", async () => {
    const qb = mockQb({});
    charges.createQueryBuilder.mockReturnValue(qb);
    await service.execute("getPaymentSummary", { kind: "TRAINING" });
    expect(kindsParam(qb)).toEqual([ChargeKind.REGISTRATION, ChargeKind.MONTHLY]);
    const all = mockQb({});
    charges.createQueryBuilder.mockReturnValue(all);
    await service.execute("getPaymentSummary", {});
    expect(kindsParam(all)).toEqual([ChargeKind.REGISTRATION, ChargeKind.MONTHLY, ChargeKind.MEMBERSHIP]);

    const revenue = mockQb([]);
    payments.createQueryBuilder.mockReturnValue(revenue);
    await service.execute("getRevenueByMonth", { from: "2026-01", to: "2026-03", kind: "MEMBERSHIP" });
    expect(kindsParam(revenue)).toEqual([ChargeKind.MEMBERSHIP]);
    // Months in Lisbon time (paidAt is stored as UTC without time zone).
    const lisbonMonth = `to_char(((p."paidAt" AT TIME ZONE 'UTC') AT TIME ZONE 'Europe/Lisbon'), 'YYYY-MM')`;
    expect(revenue.select).toHaveBeenCalledWith(lisbonMonth, "month");
    expect(revenue.andWhere).toHaveBeenCalledWith(`${lisbonMonth} BETWEEN :from AND :to`, { from: "2026-01", to: "2026-03" });
  });

  it("labels unpaid charges by kind and shows no training plan", async () => {
    charges.createQueryBuilder.mockReturnValue(
      mockQb([
        { id: "c1", kind: ChargeKind.REGISTRATION, period: "INSCRICAO", amountCents: "2500", dueDate: "2026-03-01", status: "PENDING", fullName: "Ana", memberNumber: null, planName: null },
        { id: "c2", kind: ChargeKind.MONTHLY, period: "2026-03", amountCents: "3000", dueDate: "2026-03-08", status: "PENDING", fullName: "Ana", memberNumber: null, planName: "Adultos" },
      ]),
    );
    payments.createQueryBuilder.mockReturnValue(mockQb([]));
    const result = await service.execute("listUnpaidMembers", {});
    expect(result.table?.rows.map((r) => r.Tipo)).toEqual(["Inscrição", "Mensalidade"]);
    expect(result.table?.rows[1]["Plano de quota"]).toBeNull();
    expect(JSON.stringify(result)).not.toMatch(/Plano de treino|Plano treino|trainingPlan/);
  });

  it("lists modality prices with the fee rule and the registration fee", async () => {
    modalities.find.mockResolvedValue([
      { name: "Boxe", published: true, priceGroup: { name: "Striking", monthlyPriceCents: 3500, addOnPriceCents: 1000 } },
      { name: "Yoga", published: false, priceGroup: null },
    ]);
    automation.getSettings.mockResolvedValue({ registrationFeeCents: 2500 });
    const result = await service.execute("listModalityPrices", {}, UserRole.ADMIN);
    expect(result.forLlm).toMatchObject({
      registrationFeeEuros: "25,00",
      items: [
        { modality: "Boxe", priceGroup: "Striking", monthlyEuros: "35,00", addOnEuros: "10,00" },
        { modality: "Yoga", priceGroup: null, monthlyEuros: null },
      ],
    });
    expect(String((result.forLlm as { rule: string }).rule)).toMatch(/mês seguinte/);
    expect(result.table?.rows[1]["Grupo de preço"]).toBe("Sem grupo de preço");
  });

  it("answers «quantos atletas têm a inscrição por pagar?» from the registration summary", async () => {
    registrations.list.mockResolvedValue({
      items: [],
      total: 9,
      summary: { total: 9, paid: 3, owed: 2, owedCents: 4000, legacy: 3, exempt: 1, none: 0 },
    });
    const result = await service.execute("getRegistrationSummary", {}, UserRole.ADMIN);
    expect(registrations.list).toHaveBeenCalledWith({ status: "all", limit: 1 });
    expect(result.forLlm).toMatchObject({ owed: 2, owedEuros: "40,00", legacyBeforeApp: 3, exempt: 1 });
    expect(result.table?.rows.find((r) => r.Estado === "Por pagar")).toMatchObject({ Atletas: 2, "Em falta (€)": "40,00" });
  });

  it("answers «quem é anterior à app?» with names, modalities and no contacts", async () => {
    registrations.list.mockResolvedValue({
      total: 1,
      summary: {},
      items: [
        {
          memberId: "m1",
          fullName: "Duarte Antigo",
          memberStatus: "ACTIVE",
          modalities: [{ id: "x", name: "Boxe" }],
          registrationStatus: "LEGACY",
          owedCents: 0,
          waiverNote: "nota interna",
        },
      ],
    });
    const result = await service.execute("listAthletesByRegistrationStatus", { status: "legacy" }, UserRole.ADMIN);
    expect(registrations.list).toHaveBeenCalledWith({ status: "legacy", limit: TOOL_ROW_CAP });
    expect(result.forLlm).toMatchObject({
      status: "legacy",
      total: 1,
      items: [{ name: "Duarte Antigo", modalities: ["Boxe"], registration: "Anterior à app", owedEuros: "0,00" }],
    });
    expect(result.table?.title).toBe("Inscrições: anterior à app (1)");
    expect(JSON.stringify(result)).not.toMatch(/nota interna|memberId|email|phone/);
    await expect(
      service.execute("listAthletesByRegistrationStatus", { status: "todas" }, UserRole.ADMIN),
    ).rejects.toThrow();
  });

  it("refuses registration tools when payments is off and hides them from the tool list", async () => {
    modules.isEnabled.mockImplementation(async (key: string) => key === "membership");
    await expect(service.execute("getRegistrationSummary", {}, UserRole.ADMIN)).rejects.toThrow(/payments/);
    await expect(service.execute("listAthletesByRegistrationStatus", {}, UserRole.ADMIN)).rejects.toThrow(/payments/);
    const names = (await service.listToolDefinitions(UserRole.ADMIN)).map((t) => t.function.name);
    expect(names).not.toContain("getRegistrationSummary");
    expect(names).toContain("listModalityPrices");
    expect(registrations.list).not.toHaveBeenCalled();
  });

  it("refuses sponsor tools when the sponsors module is off, even if the model asks", async () => {
    modules.isEnabled.mockImplementation(async (key: string) => key !== "sponsors");
    await expect(service.execute("listSponsorsSummary", {}, UserRole.ADMIN)).rejects.toThrow(
      SPONSORS_MODULE_OFF,
    );
    await expect(service.execute("listPublicSponsors", {}, UserRole.EDITOR)).rejects.toThrow(
      SPONSORS_MODULE_OFF,
    );
    expect(sponsors.find).not.toHaveBeenCalled();
  });

  it("rejects unknown tools", async () => {
    await expect(service.execute("dropAll", {})).rejects.toThrow(/desconhecida/i);
  });

  it("isolates TRAINING when membership is off", async () => {
    modules.isEnabled.mockImplementation(async (key: string) => key === "payments");
    charges.createQueryBuilder.mockReturnValue(
      mockQb({
        count: "2",
        amountCents: "7000",
        paidCents: "3500",
        outstandingCents: "3500",
        overdueCount: "1",
        overdueCents: "3500",
        paidCount: "1",
        pendingCount: "1",
      }),
    );
    const result = await service.execute("getPaymentSummary", { kind: "TRAINING" });
    expect(result.forLlm).toMatchObject({ kind: PlanKind.TRAINING });
    await expect(service.execute("getPaymentSummary", { kind: "MEMBERSHIP" })).rejects.toThrow(
      /membership/i,
    );
  });

  it("caps unpaid list at 50, projects raw columns, and never includes PII", async () => {
    const rows = Array.from({ length: 50 }, (_, i) => ({
      id: `c${i}`,
      kind: PlanKind.TRAINING,
      period: "2026-03",
      amountCents: "3500",
      dueDate: "2026-03-08",
      status: "PENDING",
      fullName: `Atleta ${i}`,
      memberNumber: null,
      planName: "Adultos",
    }));
    charges.createQueryBuilder.mockReturnValue(mockQb(rows));
    payments.createQueryBuilder.mockReturnValue(mockQb([]));

    const result = await service.execute("listUnpaidMembers", {});
    const payload = result.forLlm as { items: unknown[] };
    expect(payload.items.length).toBeLessThanOrEqual(TOOL_ROW_CAP);
    expect(collectForbiddenPiiKeys(result.forLlm)).toEqual([]);
    expect(collectForbiddenPiiKeys(result.table)).toEqual([]);
    expect(JSON.stringify(result.forLlm)).not.toMatch(/email|phone|nif|guardian/i);
  });

  it("hides membership fields in getMemberStatus when membership is off", async () => {
    modules.isEnabled.mockImplementation(async (key: string) => key === "payments");
    members.createQueryBuilder.mockReturnValue(
      mockQb([
        {
          id: "m1",
          fullName: "Ana Silva",
          memberNumber: "S1",
          status: "ACTIVE",
          isAthlete: true,
          isMember: true,
          membershipPlanId: "p2",
        },
      ]),
    );
    memberModalities.find.mockResolvedValue([{ memberId: "m1", modality: { name: "Boxe" } }]);
    charges.find.mockResolvedValue([{ id: "r1", memberId: "m1", status: "WAIVED", waiverReason: "LEGACY" }]);
    charges.createQueryBuilder.mockReturnValue(mockQb([]));
    payments.createQueryBuilder.mockReturnValue(mockQb([]));

    const result = await service.execute("getMemberStatus", { name: "Ana" });
    const match = (result.forLlm as { matches: Record<string, unknown>[] }).matches[0];
    expect(match).toMatchObject({
      name: "Ana Silva",
      isAthlete: true,
      modalities: ["Boxe"],
      registration: "Anterior à app",
    });
    expect(match).not.toHaveProperty("trainingPlan");
    expect(result.table?.columns).not.toContain("Plano treino");
    expect(plans.find).not.toHaveBeenCalled();
    expect(match).not.toHaveProperty("isMember");
    expect(match).not.toHaveProperty("memberNumber");
    expect(match).not.toHaveProperty("membershipPlan");
    expect(collectForbiddenPiiKeys(result.table)).toEqual([]);
  });

  it("omits disabled profiles from countActiveMembers instead of returning 0", async () => {
    modules.isEnabled.mockImplementation(async (key: string) => key === "payments");
    members.count.mockResolvedValue(7);
    const result = await service.execute("countActiveMembers", {});
    expect(result.forLlm).toMatchObject({
      activeAthletes: 7,
      enabledModules: { payments: true, membership: false },
    });
    expect(result.forLlm).not.toHaveProperty("activeMembers");
    expect(String((result.forLlm as { note?: string }).note)).toMatch(/membership/i);
    expect(result.table?.rows.map((r) => r.Grupo)).toEqual(["Atletas ativos"]);
  });

  it("fails closed when listRecentEnrollments is called with enrollments off", async () => {
    modules.isEnabled.mockImplementation(async (key: string) => key === "payments");
    await expect(service.execute("listRecentEnrollments", {})).rejects.toThrow(/enrollments/i);
  });

  it("lists recent enrollments without free-text message or contact PII", async () => {
    enrollments.createQueryBuilder.mockReturnValue(
      mockQb([
        {
          id: "e1",
          fullName: "João",
          status: "NEW",
          createdAt: new Date("2026-03-01T10:00:00Z"),
          convertedMemberId: null,
        },
      ]),
    );
    const result = await service.execute("listRecentEnrollments", { limit: 5 });
    expect(collectForbiddenPiiKeys(result.forLlm)).toEqual([]);
    expect(collectForbiddenPiiKeys(result.table)).toEqual([]);
    expect(JSON.stringify(result.forLlm)).not.toMatch(/message|email|phone|Kickboxing/i);
    expect(result.table?.rows[0]).toMatchObject({ Nome: "João", Convertida: false });
    expect(result.table?.columns).not.toContain("Interesse");
  });

  it("validates revenue month range max 24", async () => {
    await expect(
      service.execute("getRevenueByMonth", { from: "2020-01", to: "2023-01" }),
    ).rejects.toThrow(/24 meses/i);
  });

  it("hides financial tools from an EDITOR and keeps content tools", async () => {
    const names = (await service.listToolDefinitions(UserRole.EDITOR)).map((t) => t.function.name);
    expect(names).toEqual([...EDITOR_TOOL_NAMES]);
    for (const financial of FINANCIAL_TOOL_NAMES) {
      expect(names).not.toContain(financial);
    }
  });

  it("rejects financial, member and sponsor-contract tools for EDITOR", async () => {
    for (const name of [
      "getPaymentSummary",
      "listUnpaidMembers",
      "getMemberStatus",
      "listRecentEnrollments",
      "listAthletesByPaymentStatus",
      "listSponsorsSummary",
    ]) {
      await expect(service.execute(name, {}, UserRole.EDITOR)).rejects.toBeInstanceOf(
        ForbiddenException,
      );
    }
    expect(charges.createQueryBuilder).not.toHaveBeenCalled();
  });

  it("lets ADMIN query modalities and sponsor amounts without PII", async () => {
    modalities.createQueryBuilder.mockReturnValue(
      mockQb([{ name: "Boxe", athleteCount: "4" }]),
    );
    sponsors.find.mockResolvedValue([
      {
        name: "Acme",
        tier: "OURO",
        active: true,
        amountCents: 50000,
        startsAt: new Date("2026-01-01T00:00:00Z"),
        endsAt: null,
        counterpartNotes: "segredo interno",
      },
    ]);
    const modalitiesResult = await service.execute("listModalitiesWithAthleteCounts", {}, UserRole.ADMIN);
    expect(modalitiesResult.forLlm).toMatchObject({
      items: [{ name: "Boxe", activeAthletes: 4 }],
    });
    expect(JSON.stringify(modalitiesResult.forLlm)).not.toMatch(/email|fullName|citizenCard/i);

    const sponsorsResult = await service.execute("listSponsorsSummary", {}, UserRole.SUPER_ADMIN);
    expect(JSON.stringify(sponsorsResult.forLlm)).toContain("50000");
    expect(JSON.stringify(sponsorsResult.forLlm)).not.toMatch(/segredo|counterpartNotes|citizenCard/i);
    expect(collectForbiddenPiiKeys(sponsorsResult.forLlm)).toEqual([]);
  });

  it("public sponsor tool never returns amounts or contract dates", async () => {
    sponsors.find.mockResolvedValue([
      { name: "Acme", tier: "OURO", active: true, websiteUrl: "https://acme.pt" },
    ]);
    const result = await service.execute("listPublicSponsors", {}, UserRole.EDITOR);
    const json = JSON.stringify(result.forLlm);
    expect(json).toContain("Acme");
    expect(json).not.toMatch(/amountCents|counterpartNotes|startsAt|endsAt/);
    expect(collectForbiddenPiiKeys(result.forLlm)).toEqual([]);
  });
});
