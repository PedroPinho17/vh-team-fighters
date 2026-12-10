import { beforeEach, describe, expect, it, vi } from "vitest";
import ExcelJS from "exceljs";
import { BadRequestException, ConflictException } from "@nestjs/common";
import { MemberStatus } from "@vh/database";
import { MembersImportService } from "./members-import.service";

function csv(rows: string[]) {
  return Buffer.from(rows.join("\n"), "utf8");
}

describe("MembersImportService", () => {
  const members = {
    create: vi.fn(),
    findDuplicates: vi.fn(),
  };
  const modules = { isEnabled: vi.fn() };
  const billingAutomation = { suggestedMonthlyForModalities: vi.fn() };
  const audit = { record: vi.fn() };
  const modalities = { find: vi.fn() };
  const plans = { find: vi.fn() };
  const memberRepo = { findOne: vi.fn() };
  let service: MembersImportService;

  beforeEach(() => {
    vi.clearAllMocks();
    modules.isEnabled.mockImplementation(async (key: string) => key === "payments" || key === "membership");
    modalities.find.mockResolvedValue([
      { id: "m1", name: "Muay Thai", slug: "muay-thai" },
      { id: "m2", name: "Boxe", slug: "boxe" },
    ]);
    plans.find.mockResolvedValue([{ id: "p1", name: "Quota Normal" }]);
    members.findDuplicates.mockResolvedValue([]);
    memberRepo.findOne.mockResolvedValue(null);
    billingAutomation.suggestedMonthlyForModalities.mockResolvedValue({ suggestedAmountCents: 3500 });
    members.create.mockImplementation(async (dto: { fullName: string }) => ({
      id: `id-${dto.fullName}`,
      fullName: dto.fullName,
    }));
    audit.record.mockResolvedValue({});
    service = new MembersImportService(
      members as never,
      modules as never,
      billingAutomation as never,
      audit as never,
      modalities as never,
      plans as never,
      memberRepo as never,
    );
  });

  it("builds a template with Atletas and Instruções sheets", async () => {
    const file = await service.buildTemplate();
    expect(file.filename).toBe("modelo-atletas-vh.xlsx");
    expect(file.contentType).toContain("spreadsheetml");
    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load(file.buffer as unknown as ExcelJS.Buffer);
    expect(wb.getWorksheet("Atletas")?.getRow(1).getCell(1).value).toBe("Nome completo");
    const instructions = wb.getWorksheet("Instruções");
    expect(instructions?.getRow(4).getCell(1).value).toContain("Muay Thai");
    expect(String(instructions?.getRow(7).getCell(1).value ?? "")).toContain("Quota Normal");
  });

  it("previews ready, duplicate and error rows", async () => {
    members.findDuplicates.mockResolvedValueOnce([]);
    members.findDuplicates.mockResolvedValueOnce([
      { id: "x", fullName: "Ana Existente", matchedBy: ["email"], status: MemberStatus.ACTIVE, isAthlete: true, isMember: false },
    ]);
    const file = {
      originalname: "a.csv",
      buffer: csv([
        "Nome completo;Email;Telefone;Modalidades;Taxa de inscrição",
        "Novo;novo@x.pt;911111111;Muay Thai;Anterior à app",
        "Dup;dup@x.pt;922222222;Muay Thai;Cobrar",
        ";bad;933333333;Desconhecida;Cobrar",
      ]),
    };
    const preview = await service.preview(file, { defaultRegistrationMode: "LEGACY" });
    expect(preview.counts).toEqual({ ready: 1, duplicate: 1, error: 1 });
    expect(preview.rows[0].status).toBe("ready");
    expect(preview.rows[1].status).toBe("duplicate");
    expect(preview.rows[2].status).toBe("error");
  });

  it("commits with skip policy and never sends PII in MEMBERS_IMPORTED audit", async () => {
    members.findDuplicates.mockResolvedValueOnce([]);
    members.findDuplicates.mockResolvedValueOnce([
      { id: "x", fullName: "Dup", matchedBy: ["phone"], status: MemberStatus.ACTIVE, isAthlete: true, isMember: false },
    ]);
    const file = {
      originalname: "a.csv",
      buffer: csv([
        "Nome completo;Email;Telefone;Modalidades",
        "Ok;ok@x.pt;911111111;Muay Thai",
        "Dup;dup@x.pt;922222222;Muay Thai",
      ]),
    };
    const result = await service.commit(
      file,
      { duplicatePolicy: "skip", defaultRegistrationMode: "LEGACY" },
      { id: "admin-1", role: "ADMIN" },
    );
    expect(result.importedCount).toBe(1);
    expect(result.skippedDuplicates).toBe(1);
    expect(members.create).toHaveBeenCalledTimes(1);
    expect(audit.record).toHaveBeenCalledWith(
      expect.objectContaining({
        action: "MEMBERS_IMPORTED",
        metadata: expect.objectContaining({
          importedCount: 1,
          skippedDuplicates: 1,
          duplicatePolicy: "skip",
        }),
      }),
    );
    const meta = audit.record.mock.calls[0][0].metadata as Record<string, unknown>;
    expect(JSON.stringify(meta)).not.toMatch(/ok@x\.pt|911111111|citizen/i);
  });

  it("commits duplicates when policy is create (force)", async () => {
    members.findDuplicates.mockResolvedValue([
      { id: "x", fullName: "Dup", matchedBy: ["email"], status: MemberStatus.ACTIVE, isAthlete: true, isMember: false },
    ]);
    const file = {
      originalname: "a.csv",
      buffer: csv(["Nome completo;Email;Modalidades", "Dup;dup@x.pt;Muay Thai"]),
    };
    const result = await service.commit(
      file,
      { duplicatePolicy: "create", defaultRegistrationMode: "CHARGE" },
      { id: "a", role: "ADMIN" },
    );
    expect(result.importedCount).toBe(1);
    expect(members.create).toHaveBeenCalledWith(
      expect.objectContaining({ force: true, registration: { mode: "CHARGE" } }),
      expect.any(Object),
    );
  });

  it("keeps going when create fails on one row", async () => {
    members.create
      .mockRejectedValueOnce(new ConflictException("Já existe um sócio com este número."))
      .mockResolvedValueOnce({ id: "ok", fullName: "B" });
    const file = {
      originalname: "a.csv",
      buffer: csv([
        "Nome completo;Email;Modalidades;N.º Sócio;Sócio",
        "A;a@x.pt;Muay Thai;1;Sim",
        "B;b@x.pt;Muay Thai;;Não",
      ]),
    };
    const result = await service.commit(file, { duplicatePolicy: "skip" }, { id: "a", role: "ADMIN" });
    expect(result.errorCount).toBe(1);
    expect(result.importedCount).toBe(1);
    expect(result.results[0].status).toBe("error");
    expect(result.results[1].status).toBe("imported");
  });

  it("supports LEGACY, CHARGE and EXEMPT registration modes", async () => {
    const file = {
      originalname: "a.csv",
      buffer: csv([
        "Nome completo;Email;Modalidades;Taxa de inscrição;Motivo da isenção",
        "L;l@x.pt;Muay Thai;Anterior à app;",
        "C;c@x.pt;Muay Thai;Cobrar;",
        "E;e@x.pt;Muay Thai;Isento;Bolsa",
      ]),
    };
    await service.commit(file, { duplicatePolicy: "skip" }, { id: "a", role: "ADMIN" });
    expect(members.create.mock.calls[0][0].registration).toEqual({ mode: "LEGACY" });
    expect(members.create.mock.calls[1][0].registration).toEqual({ mode: "CHARGE" });
    expect(members.create.mock.calls[2][0].registration).toEqual({
      mode: "EXEMPT",
      reason: "Bolsa",
    });
  });

  it("rejects invalid options JSON", () => {
    expect(() => service.parseOptionsJson("{")).toThrow(BadRequestException);
  });

  it("maps unexpected DB errors on commit to a generic pt-PT message", async () => {
    const { QueryFailedError } = await import("typeorm");
    const { IMPORT_ROW_CREATE_FAILED } = await import("./members-import.constants");
    members.create.mockRejectedValueOnce(
      new QueryFailedError("INSERT", [], Object.assign(new Error("deadlock detected"), { code: "40P01" })),
    );
    const file = {
      originalname: "a.csv",
      buffer: csv(["Nome completo;Email;Modalidades", "A;a@x.pt;Muay Thai"]),
    };
    const result = await service.commit(file, { duplicatePolicy: "skip" }, { id: "a", role: "ADMIN" });
    expect(result.errorCount).toBe(1);
    expect(result.results[0]).toMatchObject({
      status: "error",
      reason: IMPORT_ROW_CREATE_FAILED,
    });
    expect(result.results[0]?.reason).not.toContain("deadlock");
  });
});
