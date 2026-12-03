import { beforeEach, describe, expect, it, vi } from "vitest";
import { PlanKind } from "@vh/database";
import { AssistantToolsService } from "./assistant-tools.service";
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
  qb.getRawAndEntities = vi.fn().mockResolvedValue({
    entities: Array.isArray(result) ? result : [],
    raw: [],
  });
  return qb;
}

describe("AssistantToolsService", () => {
  const modules = { isEnabled: vi.fn() };
  const charges = { createQueryBuilder: vi.fn(), find: vi.fn() };
  const members = { createQueryBuilder: vi.fn(), count: vi.fn(), findBy: vi.fn() };
  const payments = { createQueryBuilder: vi.fn() };
  const plans = { findBy: vi.fn() };
  const enrollments = { createQueryBuilder: vi.fn() };

  let service: AssistantToolsService;

  beforeEach(() => {
    vi.clearAllMocks();
    modules.isEnabled.mockImplementation(async (key: string) =>
      key === "payments" || key === "membership" ? true : false,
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

  it("caps unpaid list at 50 and never includes PII keys", async () => {
    const rows = Array.from({ length: 50 }, (_, i) => ({
      id: `c${i}`,
      kind: PlanKind.TRAINING,
      period: "2026-03",
      amountCents: 3500,
      dueDate: "2026-03-08",
      status: "PENDING",
      member: {
        fullName: `Atleta ${i}`,
        memberNumber: null,
        email: "secret@example.com",
        phone: "900000000",
        nif: "123",
      },
      plan: { name: "Adultos" },
    }));
    charges.createQueryBuilder.mockReturnValue(mockQb(rows));
    payments.createQueryBuilder.mockReturnValue(mockQb([]));

    const result = await service.execute("listUnpaidMembers", {});
    const payload = result.forLlm as { items: unknown[] };
    expect(payload.items.length).toBeLessThanOrEqual(TOOL_ROW_CAP);
    expect(collectForbiddenPiiKeys(result.forLlm)).toEqual([]);
    expect(JSON.stringify(result.forLlm)).not.toMatch(/secret@example|900000000|"nif"/i);
  });

  it("validates getMemberStatus name and keeps payloads PII-free", async () => {
    await expect(service.execute("getMemberStatus", { name: "a" })).rejects.toThrow(/2 caracteres/i);
    members.createQueryBuilder.mockReturnValue(
      mockQb([
        {
          id: "m1",
          fullName: "Ana Silva",
          memberNumber: "S1",
          status: "ACTIVE",
          isAthlete: true,
          isMember: false,
          trainingPlanId: "p1",
          membershipPlanId: null,
          email: "ana@x.pt",
          phone: "911",
        },
      ]),
    );
    plans.findBy.mockResolvedValue([{ id: "p1", name: "Adultos" }]);
    charges.find.mockResolvedValue([]);
    payments.createQueryBuilder.mockReturnValue(mockQb([]));

    const result = await service.execute("getMemberStatus", { name: "Ana" });
    expect(collectForbiddenPiiKeys(result.forLlm)).toEqual([]);
    expect(JSON.stringify(result.forLlm)).not.toContain("ana@x.pt");
  });

  it("validates revenue month range max 24", async () => {
    await expect(
      service.execute("getRevenueByMonth", { from: "2020-01", to: "2023-01" }),
    ).rejects.toThrow(/24 meses/i);
  });

  it("lists recent enrollments without emails/phones", async () => {
    const entity = {
      id: "e1",
      name: "João",
      email: "joao@x.pt",
      phone: "912",
      message: "Kickboxing",
      status: "NEW",
      createdAt: new Date("2026-03-01T10:00:00Z"),
    };
    enrollments.createQueryBuilder.mockReturnValue({
      ...mockQb([entity]),
      getRawAndEntities: vi.fn().mockResolvedValue({
        entities: [entity],
        raw: [{ e_id: "e1", convertedMemberId: null }],
      }),
    });
    const result = await service.execute("listRecentEnrollments", { limit: 5 });
    expect(collectForbiddenPiiKeys(result.forLlm)).toEqual([]);
    expect(JSON.stringify(result.forLlm)).not.toContain("joao@x.pt");
    expect(result.table?.rows[0]).toMatchObject({ Nome: "João", Convertida: false });
  });

  it("counts active members respecting enabled modules", async () => {
    modules.isEnabled.mockImplementation(async (key: string) => key === "payments");
    members.count.mockResolvedValue(7);
    const result = await service.execute("countActiveMembers", {});
    expect(result.forLlm).toMatchObject({
      activeAthletes: 7,
      activeMembers: 0,
      both: 0,
    });
  });
});
