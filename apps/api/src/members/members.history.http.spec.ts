import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { INestApplication } from "@nestjs/common";
import { Reflector } from "@nestjs/core";
import { Test } from "@nestjs/testing";
import { getDataSourceToken, getRepositoryToken } from "@nestjs/typeorm";
import request from "supertest";
import {
  AuditLog,
  Charge,
  ChargeStatus,
  Enrollment,
  Member,
  MemberModality,
  MemberStatus,
  Modality,
  Payment,
  PaymentMethod,
  Person,
  Plan,
  ChargeKind,
  ReminderLog,
  UserRole,
} from "@vh/database";
import { AdminGuard } from "../auth/auth.guard";
import { PermissionGuard } from "../auth/permission.guard";
import { AuditService } from "../billing/audit.service";
import { BillingAutomationService } from "../billing/billing-automation.service";
import { MediaService } from "../media/media.service";
import { ModulesService } from "../modules/modules.service";
import { mockQb } from "../testing/query-builder.mock";
import { MembersController } from "./members.controller";
import { MembersService } from "./members.service";
import { MemberGdprService } from "./member-gdpr.service";
import { MembersWelcomeMailer } from "./members-welcome.mailer";

const { getSession } = vi.hoisted(() => ({ getSession: vi.fn() }));

vi.mock("../auth/auth", () => ({ auth: { api: { getSession } } }));
vi.mock("better-auth/node", () => ({ fromNodeHeaders: (h: unknown) => h }));

function asRole(role: string) {
  getSession.mockResolvedValue({
    user: { id: `${role}-1`, role, mustChangePassword: false },
    session: { authMethod: "passkey" },
  });
}

const athlete = {
  id: "m1",
  fullName: "Ana Silva",
  isAthlete: true,
  isMember: false,
  status: MemberStatus.ACTIVE,
  joinedAt: "2026-01-10",
  createdAt: new Date("2026-01-10T09:00:00Z"),
  enrollmentId: null,
  email: "ana@example.com",
};

const trainingCharge = {
  id: "c1",
  memberId: "m1",
  planId: "plan-t",
  kind: ChargeKind.MONTHLY,
  period: "2026-02",
  amountCents: 3000,
  dueDate: "2026-02-08",
  status: ChargeStatus.PAID,
  waivedReason: null,
  createdAt: new Date("2026-02-01T08:00:00Z"),
  updatedAt: new Date("2026-02-05T10:00:00Z"),
};

describe("GET /api/admin/members/:id/history", () => {
  let app: INestApplication;
  const membersRepo = { findOneBy: vi.fn() };
  const chargesRepo = { find: vi.fn() };
  const paymentsRepo = { createQueryBuilder: vi.fn() };
  const remindersRepo = { createQueryBuilder: vi.fn() };
  const auditRepo = { createQueryBuilder: vi.fn() };
  const plansRepo = { find: vi.fn() };
  const modules = { isEnabled: vi.fn() };
  let paymentsQb: ReturnType<typeof mockQb>;
  let remindersQb: ReturnType<typeof mockQb>;
  let auditQb: ReturnType<typeof mockQb>;

  function flags(payments: boolean, membership: boolean) {
    modules.isEnabled.mockImplementation(async (key: string) =>
      key === "payments" ? payments : key === "membership" ? membership : true,
    );
  }

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      controllers: [MembersController],
      providers: [
        Reflector,
        AdminGuard,
        PermissionGuard,
        MembersService,
        { provide: MemberGdprService, useValue: { export: vi.fn(), anonymise: vi.fn(), setPublicationConsent: vi.fn() } },
        { provide: getRepositoryToken(Member), useValue: membersRepo },
        { provide: getRepositoryToken(Plan), useValue: plansRepo },
        { provide: getRepositoryToken(Charge), useValue: chargesRepo },
        { provide: getRepositoryToken(Payment), useValue: paymentsRepo },
        { provide: getRepositoryToken(Enrollment), useValue: {} },
        { provide: getRepositoryToken(Person), useValue: {} },
        { provide: getRepositoryToken(ReminderLog), useValue: remindersRepo },
        { provide: getRepositoryToken(AuditLog), useValue: auditRepo },
        {
          provide: getRepositoryToken(MemberModality),
          useValue: { find: vi.fn().mockResolvedValue([]), createQueryBuilder: vi.fn() },
        },
        { provide: getRepositoryToken(Modality), useValue: { find: vi.fn().mockResolvedValue([]) } },
        { provide: getDataSourceToken(), useValue: { transaction: vi.fn() } },
        { provide: ModulesService, useValue: modules },
        { provide: AuditService, useValue: { record: vi.fn() } },
        {
          provide: BillingAutomationService,
          useValue: {
            ensureAthleteOnCreate: vi.fn(),
            recomputeCurrentMonthly: vi.fn(),
            ensureBillingForActiveAthlete: vi.fn(),
          },
        },
        {
          provide: MediaService,
          useValue: { tryDeleteMemberPhoto: vi.fn(), tryDeleteAvatar: vi.fn(), deleteObject: vi.fn() },
        },
        {
          provide: MembersWelcomeMailer,
          useValue: { enabled: false, sendAthleteWelcome: vi.fn() },
        },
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
    asRole(UserRole.ADMIN);
    flags(true, true);
    membersRepo.findOneBy.mockResolvedValue({ ...athlete });
    chargesRepo.find.mockResolvedValue([trainingCharge]);
    plansRepo.find.mockResolvedValue([{ id: "plan-t", name: "Mensalidade Adultos" }]);
    paymentsQb = mockQb({
      getMany: [
        {
          id: "p1",
          chargeId: "c1",
          amountCents: 3000,
          method: PaymentMethod.CASH,
          paidAt: new Date("2026-02-05T10:00:00Z"),
          reference: null,
        },
      ],
    });
    remindersQb = mockQb({ getMany: [] });
    auditQb = mockQb({ getMany: [] });
    paymentsRepo.createQueryBuilder.mockReturnValue(paymentsQb);
    remindersRepo.createQueryBuilder.mockReturnValue(remindersQb);
    auditRepo.createQueryBuilder.mockReturnValue(auditQb);
  });

  const get = (path = "/api/admin/members/m1/history") => request(app.getHttpServer()).get(path);

  it("no session → 401", async () => {
    getSession.mockResolvedValue(null);
    expect((await get()).status).toBe(401);
  });

  it.each([UserRole.EDITOR, UserRole.NONE])("%s → 403 and nothing is read", async (role) => {
    asRole(role);
    const res = await get();
    expect(res.status).toBe(403);
    expect(membersRepo.findOneBy).not.toHaveBeenCalled();
    expect(chargesRepo.find).not.toHaveBeenCalled();
  });

  it.each([UserRole.ADMIN, UserRole.SUPER_ADMIN])("%s → 200 with the timeline", async (role) => {
    asRole(role);
    const res = await get();
    expect(res.status).toBe(200);
    expect(res.body.memberId).toBe("m1");
    expect(res.body.limit).toBe(100);
    expect(res.body.items.map((i: { type: string }) => i.type)).toEqual([
      "PAYMENT",
      "CHARGE",
      "REGISTERED",
    ]);
    expect(res.body.items[0]).toMatchObject({
      title: "Pagamento recebido (Dinheiro)",
      amountCents: 3000,
      timestamp: "2026-02-05T10:00:00.000Z",
    });
    expect(JSON.stringify(res.body)).not.toContain("ana@example.com");
  });

  it("caps ?limit at 200", async () => {
    const res = await get("/api/admin/members/m1/history?limit=5000");
    expect(res.status).toBe(200);
    expect(res.body.limit).toBe(200);
    expect(paymentsQb.take).toHaveBeenCalledWith(200);
    expect(auditQb.take).toHaveBeenCalledWith(200);
  });

  it("403 when both billing modules are off", async () => {
    flags(false, false);
    const res = await get();
    expect(res.status).toBe(403);
    expect(membersRepo.findOneBy).not.toHaveBeenCalled();
  });

  it("404 for an athlete when payments is off (same as GET /members/:id)", async () => {
    flags(false, true);
    const res = await get();
    expect(res.status).toBe(404);
    expect(chargesRepo.find).not.toHaveBeenCalled();
  });

  it("404 for an unknown member", async () => {
    membersRepo.findOneBy.mockResolvedValue(null);
    expect((await get("/api/admin/members/nope/history")).status).toBe(404);
  });

  it("athlete + sócio with membership off: only REGISTRATION/MONTHLY charges are read", async () => {
    membersRepo.findOneBy.mockResolvedValue({ ...athlete, isMember: true });
    flags(true, false);
    const res = await get();
    expect(res.status).toBe(200);
    const where = chargesRepo.find.mock.calls[0][0].where;
    expect(where.memberId).toBe("m1");
    expect(where.kind.value).toEqual(["REGISTRATION", "MONTHLY"]);
    // Payments / reminders / audits are scoped to those charge ids only.
    expect(paymentsQb.andWhere).toHaveBeenCalledWith("p.chargeId IN (:...chargeIds)", {
      chargeIds: ["c1"],
    });
    expect(remindersQb.where).toHaveBeenCalledWith("r.chargeId IN (:...chargeIds)", {
      chargeIds: ["c1"],
    });
    expect(auditQb.where).toHaveBeenCalledWith(expect.stringContaining("Charge"), {
      memberId: "m1",
      chargeIds: ["c1"],
    });
  });

  it("no visible charges: payments and reminders are not queried at all", async () => {
    chargesRepo.find.mockResolvedValue([]);
    const res = await get();
    expect(res.status).toBe(200);
    expect(paymentsRepo.createQueryBuilder).not.toHaveBeenCalled();
    expect(remindersRepo.createQueryBuilder).not.toHaveBeenCalled();
    // Audit scope falls back to the member's own record only.
    expect(auditQb.where).toHaveBeenCalledWith(
      "((a.entityType = 'Member' AND a.entityId = :memberId))",
      { memberId: "m1", chargeIds: [] },
    );
    expect(res.body.items.map((i: { type: string }) => i.type)).toEqual(["REGISTERED"]);
  });
});
