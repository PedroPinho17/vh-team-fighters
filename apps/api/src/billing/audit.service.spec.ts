import { describe, expect, it } from "vitest";
import { AuditService } from "./audit.service";
import { mockQb } from "../testing/query-builder.mock";

describe("AuditService.monthlyGenerationDone", () => {
  const build = (row: unknown) => {
    const qb = mockQb({ getOne: row });
    const service = new AuditService({ createQueryBuilder: () => qb } as never);
    return { qb, service };
  };

  it("looks for a monthly generation of the period without failures", async () => {
    const { qb, service } = build({ id: "a1" });
    expect(await service.monthlyGenerationDone("2026-03")).toBe(true);
    expect(qb.where).toHaveBeenCalledWith("a.action = :action", { action: "CHARGES_GENERATED" });
    expect(qb.andWhere).toHaveBeenCalledWith("a.metadata ->> 'period' = :period", { period: "2026-03" });
    expect(qb.andWhere).toHaveBeenCalledWith("a.metadata ->> 'kind' = :kind", { kind: "MONTHLY" });
    expect(qb.andWhere).toHaveBeenCalledWith("COALESCE(a.metadata ->> 'failed', '0') = '0'");
  });

  it("is false when there is none", async () => {
    expect(await build(null).service.monthlyGenerationDone("2026-03")).toBe(false);
  });
});
