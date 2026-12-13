import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { INestApplication } from "@nestjs/common";
import { Reflector } from "@nestjs/core";
import { Test } from "@nestjs/testing";
import { getDataSourceToken, getRepositoryToken } from "@nestjs/typeorm";
import { plainToInstance } from "class-transformer";
import { validate } from "class-validator";
import request from "supertest";
import {
  Charge,
  ChargeKind,
  ChargeStatus,
  Member,
  Payment,
  PaymentMethod,
  Plan,
  PlanKind,
  UserRole,
} from "@vh/database";
import { AdminGuard } from "../auth/auth.guard";
import { PermissionGuard } from "../auth/permission.guard";
import { AuditController } from "../audit/audit.controller";
import { AuditService } from "../billing/audit.service";
import { BillingAutomationService } from "../billing/billing-automation.service";
import { MembersController } from "../members/members.controller";
import { MembersService } from "../members/members.service";
import { MemberGdprService } from "../members/member-gdpr.service";
import { ModuleFlagGuard } from "../modules/module-flag.guard";
import { ModulesService } from "../modules/modules.service";
import { PaymentsController } from "../payments/payments.controller";
import { PaymentReceiptService } from "../payments/payment-receipt.service";
import { PaymentsService } from "../payments/payments.service";
import { RemindersController } from "../reminders/reminders.controller";
import { RunRemindersDto } from "../reminders/reminders.dto";
import { RemindersService } from "../reminders/reminders.service";
import { mockQb } from "../testing/query-builder.mock";
import { UpdatePaymentDto } from "../payments/payments.dto";
import {
  CreateOneOffChargeDto,
  GenerateChargesDto,
  OverrideChargeAmountDto,
  RecordPaymentDto,
  UpdateChargeDto,
  WaiveChargeDto,
} from "./charges.dto";
import { ChargesController } from "./charges.controller";
import { ChargesService } from "./charges.service";

const { getSession } = vi.hoisted(() => ({ getSession: vi.fn() }));

vi.mock("../auth/auth", () => ({ auth: { api: { getSession } } }));
vi.mock("better-auth/node", () => ({ fromNodeHeaders: (h: unknown) => h }));

function asRole(role: string) {
  getSession.mockResolvedValue({
    user: { id: `${role}-1`, role, mustChangePassword: false },
    session: { authMethod: "passkey" },
  });
}

const binaryParser = (res: any, cb: (err: Error | null, body: any) => void) => {
  const chunks: Buffer[] = [];
  res.on("data", (c: Buffer) => chunks.push(c));
  res.on("end", () => cb(null, Buffer.concat(chunks)));
};

const unpaidCharge = {
  id: "c1",
  memberId: "m1",
  planId: "p1",
  kind: ChargeKind.MONTHLY,
  period: "2026-03",
  amountCents: 3000,
  dueDate: "2000-03-08",
  status: ChargeStatus.PENDING,
  waivedReason: null,
  member: { id: "m1", fullName: "Ana Silva", email: "ana@example.com", phone: "912345678", guardianPhone: null, memberNumber: null },
  plan: { id: "p1", name: "Mensalidade", kind: PlanKind.TRAINING },
};

describe("billing admin HTTP (roles + module gating)", () => {
  let app: INestApplication;
  const chargesRepo = {
    create: vi.fn((x) => x),
    findOneBy: vi.fn(),
    find: vi.fn().mockResolvedValue([]),
    save: vi.fn(),
    createQueryBuilder: vi.fn(),
  };
  const membersRepo = { createQueryBuilder: vi.fn() };
  const plansRepo = { find: vi.fn() };
  const paymentsRepo = { createQueryBuilder: vi.fn() };
  const modules = { isEnabled: vi.fn() };
  const audit = { record: vi.fn(), list: vi.fn().mockResolvedValue({ items: [], total: 0 }) };
  const dataSource = {
    transaction: vi.fn(),
    query: vi.fn().mockResolvedValue([]),
  };
  const stubService = { list: vi.fn(), get: vi.fn(), history: vi.fn(), create: vi.fn(), patch: vi.fn(), remove: vi.fn(), voidPayment: vi.fn(), run: vi.fn() };

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      controllers: [
        ChargesController,
        MembersController,
        PaymentsController,
        RemindersController,
        AuditController,
      ],
      providers: [
        Reflector,
        AdminGuard,
        PermissionGuard,
        ModuleFlagGuard,
        ChargesService,
        { provide: getRepositoryToken(Charge), useValue: chargesRepo },
        { provide: getRepositoryToken(Member), useValue: membersRepo },
        { provide: getRepositoryToken(Plan), useValue: plansRepo },
        { provide: getRepositoryToken(Payment), useValue: paymentsRepo },
        { provide: getDataSourceToken(), useValue: dataSource },
        { provide: ModulesService, useValue: modules },
        { provide: AuditService, useValue: audit },
        {
          provide: BillingAutomationService,
          useValue: {
            ensureAllMonthlyCharges: vi
              .fn()
              .mockResolvedValue({ period: "2026-03", created: 0, skipped: 0, failed: 0 }),
            getSettings: vi.fn().mockResolvedValue({ graceDaysBeforeOverdue: 0 }),
          },
        },
        { provide: MembersService, useValue: stubService },
        { provide: MemberGdprService, useValue: { export: vi.fn(), anonymise: vi.fn(), setPublicationConsent: vi.fn() } },
        { provide: PaymentsService, useValue: stubService },
        {
          provide: PaymentReceiptService,
          useValue: { buildForCharge: vi.fn(), tryBuildAttachment: vi.fn() },
        },
        { provide: RemindersService, useValue: stubService },
      ],
    }).compile();
    app = moduleRef.createNestApplication();
    await app.init();
  });

  afterAll(async () => {
    await app.close();
  });

  beforeEach(() => {
    vi.clearAllMocks();
    dataSource.query.mockResolvedValue([]);
    modules.isEnabled.mockResolvedValue(true);
    audit.list.mockResolvedValue({ items: [], total: 0 });
    stubService.list.mockResolvedValue({ items: [] });
    stubService.run.mockResolvedValue({ enqueued: 0 });
    asRole(UserRole.ADMIN);
  });

  const ROUTES = [
    ["post", "/api/admin/charges/generate"],
    ["get", "/api/admin/charges"],
    ["get", "/api/admin/charges/summary"],
    ["get", "/api/admin/charges/export"],
    ["post", "/api/admin/charges/one-off"],
    ["patch", "/api/admin/charges/c1"],
    ["delete", "/api/admin/charges/c1"],
    ["patch", "/api/admin/charges/c1/waive"],
    ["post", "/api/admin/charges/c1/payments"],
    ["get", "/api/admin/members"],
    ["get", "/api/admin/members/m1"],
    ["get", "/api/admin/members/m1/history"],
    ["post", "/api/admin/members"],
    ["patch", "/api/admin/members/m1"],
    ["delete", "/api/admin/members/m1"],
    ["get", "/api/admin/members/pricing?modalityIds=mod-1"],
    ["get", "/api/admin/payments"],
    ["patch", "/api/admin/payments/pay1"],
    ["delete", "/api/admin/payments/pay1"],
    ["post", "/api/admin/reminders/run"],
    ["get", "/api/admin/audit-logs"],
  ] as const;

  it.each(ROUTES)("EDITOR → 403 on %s %s", async (method, path) => {
    asRole(UserRole.EDITOR);
    const res = await request(app.getHttpServer())[method](path).send({});
    expect(res.status).toBe(403);
    for (const fn of Object.values(stubService)) expect(fn).not.toHaveBeenCalled();
    expect(chargesRepo.createQueryBuilder).not.toHaveBeenCalled();
  });

  it.each(ROUTES)("no session → 401 on %s %s", async (method, path) => {
    getSession.mockResolvedValue(null);
    const res = await request(app.getHttpServer())[method](path).send({});
    expect(res.status).toBe(401);
  });

  it("ADMIN reaches the audit log and member list", async () => {
    expect((await request(app.getHttpServer()).get("/api/admin/audit-logs")).status).toBe(200);
    expect((await request(app.getHttpServer()).get("/api/admin/members")).status).toBe(200);
  });

  describe("module gating", () => {
    it("generate TRAINING → 403 when payments is off", async () => {
      modules.isEnabled.mockImplementation(async (key: string) => key !== "payments");
      const res = await request(app.getHttpServer())
        .post("/api/admin/charges/generate")
        .send({ period: "2026-03", kind: PlanKind.TRAINING });
      expect(res.status).toBe(403);
      expect(res.body.message).toMatch(/payments/);
    });

    it("generate MEMBERSHIP → 403 when membership is off", async () => {
      modules.isEnabled.mockImplementation(async (key: string) => key !== "membership");
      const res = await request(app.getHttpServer())
        .post("/api/admin/charges/generate")
        .send({ period: "2026", kind: PlanKind.MEMBERSHIP });
      expect(res.status).toBe(403);
      expect(res.body.message).toMatch(/membership/);
    });

    it("charge list → 403 when both billing modules are off", async () => {
      modules.isEnabled.mockResolvedValue(false);
      const res = await request(app.getHttpServer()).get("/api/admin/charges");
      expect(res.status).toBe(403);
    });

    it("charge list with kind=TRAINING → 403 when only membership is on", async () => {
      modules.isEnabled.mockImplementation(async (key: string) => key !== "payments");
      const res = await request(app.getHttpServer()).get("/api/admin/charges?kind=TRAINING");
      expect(res.status).toBe(403);
    });

    it("reminders/run → 403 when email_reminders is off", async () => {
      modules.isEnabled.mockImplementation(async (key: string) => key !== "email_reminders");
      const res = await request(app.getHttpServer()).post("/api/admin/reminders/run").send({});
      expect(res.status).toBe(403);
      expect(res.body.message).toMatch(/email_reminders/);
      expect(stubService.run).not.toHaveBeenCalled();
    });

    it("reminders/run → 201 when enabled", async () => {
      const res = await request(app.getHttpServer())
        .post("/api/admin/reminders/run")
        .send({ dryRun: true });
      expect(res.status).toBe(201);
      expect(stubService.run).toHaveBeenCalled();
    });
  });

  describe("export", () => {
    beforeEach(() => {
      chargesRepo.createQueryBuilder.mockReturnValue(mockQb({ getMany: [unpaidCharge] }));
      paymentsRepo.createQueryBuilder.mockReturnValue(mockQb({ getRawMany: [] }));
    });

    it("CSV download has BOM, semicolons and attachment headers", async () => {
      const res = await request(app.getHttpServer())
        .get("/api/admin/charges/export?format=csv")
        .buffer(true)
        .parse(binaryParser);
      expect(res.status).toBe(200);
      expect(res.headers["content-type"]).toContain("text/csv");
      expect(res.headers["content-disposition"]).toMatch(
        /attachment; filename="cobrancas-em-falta-\d{4}-\d{2}\.csv"/,
      );
      const body = res.body as Buffer;
      expect([...body.subarray(0, 3)]).toEqual([0xef, 0xbb, 0xbf]);
      expect(body.toString("utf8")).toContain("Ana Silva");
      expect(body.toString("utf8")).toContain(";");
    });

    it.each([
      ["overdueOnly=false", "todas"],
      ["status=all", "todas"],
      ["overdueOnly=true", "em-atraso"],
      ["status=PAID", "pagas"],
    ])("names the file after the filter applied (%s → %s)", async (query, slug) => {
      const res = await request(app.getHttpServer())
        .get(`/api/admin/charges/export?format=csv&period=2026-11&${query}`)
        .buffer(true)
        .parse(binaryParser);
      expect(res.status).toBe(200);
      expect(res.headers["content-disposition"]).toContain(`filename="cobrancas-${slug}-2026-11.csv"`);
    });

    it("PDF download starts with %PDF-", async () => {
      const res = await request(app.getHttpServer())
        .get("/api/admin/charges/export?format=pdf")
        .buffer(true)
        .parse(binaryParser);
      expect(res.status).toBe(200);
      expect(res.headers["content-type"]).toContain("application/pdf");
      expect((res.body as Buffer).subarray(0, 5).toString("latin1")).toBe("%PDF-");
    });

    it("unknown format → 400", async () => {
      const res = await request(app.getHttpServer()).get("/api/admin/charges/export?format=xls");
      expect(res.status).toBe(400);
    });
  });
});

describe("billing DTO validation", () => {
  async function errorsOf<T extends object>(cls: new () => T, body: unknown) {
    return validate(plainToInstance(cls, body) as object, {
      whitelist: true,
      forbidNonWhitelisted: true,
    });
  }

  it("GenerateChargesDto", async () => {
    expect(await errorsOf(GenerateChargesDto, { period: "2026-03", kind: "TRAINING" })).toHaveLength(0);
    expect(await errorsOf(GenerateChargesDto, { period: "2026", kind: "MEMBERSHIP" })).toHaveLength(0);
    expect((await errorsOf(GenerateChargesDto, { period: "03/2026", kind: "TRAINING" })).length).toBeGreaterThan(0);
    expect((await errorsOf(GenerateChargesDto, { period: "2026-03", kind: "OTHER" })).length).toBeGreaterThan(0);
  });

  it("WaiveChargeDto requires a reason", async () => {
    expect(await errorsOf(WaiveChargeDto, { waivedReason: "Bolsa" })).toHaveLength(0);
    expect((await errorsOf(WaiveChargeDto, { waivedReason: "   " })).length).toBeGreaterThan(0);
    expect((await errorsOf(WaiveChargeDto, {})).length).toBeGreaterThan(0);
  });

  it("RecordPaymentDto", async () => {
    expect(await errorsOf(RecordPaymentDto, { method: PaymentMethod.CASH })).toHaveLength(0);
    expect(
      await errorsOf(RecordPaymentDto, {
        method: PaymentMethod.MBWAY,
        amountCents: 1500,
        paidAt: "2026-03-01T10:00:00.000Z",
        reference: "REF1",
        notes: null,
      }),
    ).toHaveLength(0);
    expect((await errorsOf(RecordPaymentDto, { method: "BITCOIN" })).length).toBeGreaterThan(0);
    expect((await errorsOf(RecordPaymentDto, { method: "CASH", amountCents: 0 })).length).toBeGreaterThan(0);
    expect((await errorsOf(RecordPaymentDto, { method: "CASH", amountCents: 1.5 })).length).toBeGreaterThan(0);
    expect((await errorsOf(RecordPaymentDto, { method: "CASH", paidAt: "ontem" })).length).toBeGreaterThan(0);
  });

  it("CreateOneOffChargeDto", async () => {
    const ok = { memberId: "m1", amountCents: 1500, dueDate: "2026-05-10" };
    expect(await errorsOf(CreateOneOffChargeDto, ok)).toHaveLength(0);
    expect(
      await errorsOf(CreateOneOffChargeDto, { ...ok, planId: "p1", description: "Kimono" }),
    ).toHaveLength(0);
    expect((await errorsOf(CreateOneOffChargeDto, { ...ok, memberId: "" })).length).toBeGreaterThan(0);
    expect((await errorsOf(CreateOneOffChargeDto, { ...ok, amountCents: 0 })).length).toBeGreaterThan(0);
    expect((await errorsOf(CreateOneOffChargeDto, { ...ok, amountCents: 1.5 })).length).toBeGreaterThan(0);
    expect((await errorsOf(CreateOneOffChargeDto, { ...ok, dueDate: "10/05/2026" })).length).toBeGreaterThan(0);
    expect((await errorsOf(CreateOneOffChargeDto, { ...ok, kind: "OTHER" })).length).toBeGreaterThan(0);
    expect((await errorsOf(CreateOneOffChargeDto, { ...ok, period: "2026-05" })).length).toBeGreaterThan(0);
  });

  it("UpdateChargeDto", async () => {
    expect(await errorsOf(UpdateChargeDto, { dueDate: "2026-05-10" })).toHaveLength(0);
    expect((await errorsOf(UpdateChargeDto, { amountCents: 2000 })).length).toBeGreaterThan(0);
    expect((await errorsOf(UpdateChargeDto, { amountCents: 0 })).length).toBeGreaterThan(0);
    expect((await errorsOf(UpdateChargeDto, { dueDate: "amanhã" })).length).toBeGreaterThan(0);
    expect(await errorsOf(OverrideChargeAmountDto, { amountCents: 0, reason: "Oferta" })).toHaveLength(0);
    expect(await errorsOf(OverrideChargeAmountDto, { amountCents: 100_000, reason: "Tecto" })).toHaveLength(0);
    expect((await errorsOf(OverrideChargeAmountDto, { amountCents: 100_001, reason: "Tecto" })).length).toBeGreaterThan(0);
    expect((await errorsOf(OverrideChargeAmountDto, { amountCents: -1, reason: "Negativo" })).length).toBeGreaterThan(0);
    expect((await errorsOf(OverrideChargeAmountDto, { amountCents: 100 })).length).toBeGreaterThan(0);
    // period is part of the unique key and can never be edited
    expect((await errorsOf(UpdateChargeDto, { period: "2026-06" })).length).toBeGreaterThan(0);
  });

  it("UpdatePaymentDto", async () => {
    expect(await errorsOf(UpdatePaymentDto, { method: PaymentMethod.CARD })).toHaveLength(0);
    expect(
      await errorsOf(UpdatePaymentDto, { amountCents: 500, paidAt: "2026-03-01T10:00:00.000Z", notes: null }),
    ).toHaveLength(0);
    expect((await errorsOf(UpdatePaymentDto, { method: "BITCOIN" })).length).toBeGreaterThan(0);
    expect((await errorsOf(UpdatePaymentDto, { amountCents: 0 })).length).toBeGreaterThan(0);
    expect((await errorsOf(UpdatePaymentDto, { paidAt: "ontem" })).length).toBeGreaterThan(0);
    // memberId must stay equal to Charge.memberId, so it is not editable
    expect((await errorsOf(UpdatePaymentDto, { memberId: "m2" })).length).toBeGreaterThan(0);
  });

  it("RunRemindersDto", async () => {
    expect(await errorsOf(RunRemindersDto, {})).toHaveLength(0);
    expect(await errorsOf(RunRemindersDto, { daysBeforeDue: 3, dryRun: true })).toHaveLength(0);
    expect((await errorsOf(RunRemindersDto, { daysBeforeDue: -1 })).length).toBeGreaterThan(0);
    expect((await errorsOf(RunRemindersDto, { daysBeforeDue: 99 })).length).toBeGreaterThan(0);
  });
});
