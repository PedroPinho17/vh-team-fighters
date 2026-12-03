import { beforeEach, describe, expect, it, vi } from "vitest";
import { PlanKind } from "@vh/database";
import { AssistantToolsService } from "./assistant-tools.service";
import { buildAssistantTools } from "./assistant-tool-defs";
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

describe("AssistantToolsService", () => {
  const modules = { isEnabled: vi.fn() };
  const charges = { createQueryBuilder: vi.fn(), find: vi.fn() };
  const members = { createQueryBuilder: vi.fn(), count: vi.fn(), find: vi.fn() };
  const payments = { createQueryBuilder: vi.fn() };
  const plans = { find: vi.fn() };
  const enrollments = { createQueryBuilder: vi.fn() };

  let service: AssistantToolsService;

  beforeEach(() => {
    vi.clearAllMocks();
    modules.isEnabled.mockImplementation(async (key: string) =>
      key === "payments" || key === "membership" || key === "enrollments" ? true : false,
    );
    service = new AssistantToolsService(
      charges as never,
      members as never,
      payments as never,
      plans as never,
      enrollments as never,
      modules as never,
    );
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
          trainingPlanId: "p1",
          membershipPlanId: "p2",
        },
      ]),
    );
    plans.find.mockResolvedValue([{ id: "p1", name: "Adultos" }]);
    charges.createQueryBuilder.mockReturnValue(mockQb([]));
    payments.createQueryBuilder.mockReturnValue(mockQb([]));

    const result = await service.execute("getMemberStatus", { name: "Ana" });
    const match = (result.forLlm as { matches: Record<string, unknown>[] }).matches[0];
    expect(match).toMatchObject({ name: "Ana Silva", isAthlete: true, trainingPlan: "Adultos" });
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
});
