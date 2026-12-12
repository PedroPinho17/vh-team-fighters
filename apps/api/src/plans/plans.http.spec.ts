import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { INestApplication } from "@nestjs/common";
import { Reflector } from "@nestjs/core";
import { Test } from "@nestjs/testing";
import { getRepositoryToken } from "@nestjs/typeorm";
import request from "supertest";
import { BillingCycle, Charge, Member, Modality, Plan, PlanKind, PriceGroup, UserRole } from "@vh/database";
import { AdminGuard } from "../auth/auth.guard";
import { PermissionGuard } from "../auth/permission.guard";
import { ContentTranslationsService } from "../content-translations/content-translations.service";
import { ModulesService } from "../modules/modules.service";
import { BodyValidationPipe } from "../testing/body-validation.pipe";
import { PlansController } from "./plans.controller";
import { UpsertPlanDto } from "./plans.dto";
import { PlansService } from "./plans.service";

const { getSession } = vi.hoisted(() => ({ getSession: vi.fn() }));

vi.mock("../auth/auth", () => ({ auth: { api: { getSession } } }));
vi.mock("better-auth/node", () => ({ fromNodeHeaders: (h: unknown) => h }));

function asRole(role: string) {
  getSession.mockResolvedValue({
    user: { id: `${role}-1`, role, mustChangePassword: false },
    session: { authMethod: "passkey" },
  });
}

const validPlan = {
  name: "Mensalidade Adultos",
  kind: PlanKind.TRAINING,
  billingCycle: BillingCycle.MONTHLY,
  amountCents: 3000,
};

describe("plans HTTP", () => {
  let app: INestApplication;
  const plansRepo = {
    find: vi.fn(),
    findOneBy: vi.fn(),
    save: vi.fn(async (x) => ({ id: "p1", ...x })),
    create: vi.fn((x) => x),
    remove: vi.fn(),
    createQueryBuilder: vi.fn(),
  };
  const chargesRepo = { count: vi.fn().mockResolvedValue(0) };
  const membersRepo = { count: vi.fn().mockResolvedValue(0) };
  const modules = { isEnabled: vi.fn() };
  const priceGroupsRepo = { find: vi.fn() };
  const modalitiesRepo = { find: vi.fn() };
  /** Every module on except the ones listed. */
  const modulesOff = (...off: string[]) =>
    modules.isEnabled.mockImplementation(async (key: string) => !off.includes(key));
  const translations = { deleteForEntity: vi.fn(), enqueueStaleDeeplRefresh: vi.fn() };

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      controllers: [PlansController],
      providers: [
        Reflector,
        AdminGuard,
        PermissionGuard,
        PlansService,
        { provide: getRepositoryToken(Plan), useValue: plansRepo },
        { provide: getRepositoryToken(Charge), useValue: chargesRepo },
        { provide: getRepositoryToken(Member), useValue: membersRepo },
        { provide: getRepositoryToken(PriceGroup), useValue: priceGroupsRepo },
        { provide: getRepositoryToken(Modality), useValue: modalitiesRepo },
        { provide: ModulesService, useValue: modules },
        { provide: ContentTranslationsService, useValue: translations },
      ],
    }).compile();
    app = moduleRef.createNestApplication();
    app.useGlobalPipes(new BodyValidationPipe(UpsertPlanDto));
    await app.init();
  });

  afterAll(async () => {
    await app.close();
  });

  beforeEach(() => {
    vi.clearAllMocks();
    modules.isEnabled.mockResolvedValue(true);
    plansRepo.find.mockResolvedValue([]);
    plansRepo.save.mockImplementation(async (x) => ({ id: "p1", ...x }));
    plansRepo.create.mockImplementation((x) => x);
    plansRepo.createQueryBuilder.mockReturnValue({
      select: vi.fn().mockReturnValue({ getRawOne: vi.fn().mockResolvedValue({ max: null }) }),
    });
    asRole(UserRole.ADMIN);
  });

  it("public plans need no session", async () => {
    getSession.mockResolvedValue(null);
    const res = await request(app.getHttpServer()).get("/api/public/plans");
    expect(res.status).toBe(200);
  });

  it("public price list: public training plans while «plans» is on", async () => {
    getSession.mockResolvedValue(null);
    plansRepo.find.mockResolvedValue([{ id: "p1", name: "Mensalidade", amountCents: 3000 }]);
    const res = await request(app.getHttpServer()).get("/api/public/plans");
    expect(res.body).toEqual([{ id: "p1", name: "Mensalidade", amountCents: 3000 }]);
    expect(plansRepo.find).toHaveBeenCalledWith(
      expect.objectContaining({ where: { active: true, isPublic: true, kind: PlanKind.TRAINING } }),
    );
    expect(priceGroupsRepo.find).not.toHaveBeenCalled();
  });

  it("public price list: price groups (confirmed, with their modalities) while «plans» is off", async () => {
    getSession.mockResolvedValue(null);
    modulesOff("plans");
    priceGroupsRepo.find.mockResolvedValue([
      { id: "g2", name: "Jiu Jitsu", monthlyPriceCents: 1500, sortOrder: 2, active: true, amountPendingConfirmation: true },
      { id: "g1", name: "Striking", monthlyPriceCents: 3500, sortOrder: 1, active: true, amountPendingConfirmation: false },
    ]);
    modalitiesRepo.find.mockResolvedValue([
      { name: "Kickboxing", priceGroupId: "g1", published: true, order: 2 },
      { name: "Boxe", priceGroupId: "g1", published: true, order: 1 },
      { name: "Escondida", priceGroupId: "g1", published: false, order: 3 },
    ]);
    const res = await request(app.getHttpServer()).get("/api/public/plans");
    expect(res.status).toBe(200);
    expect(res.body).toEqual([
      {
        id: "g1",
        name: "Striking",
        description: "Boxe, Kickboxing",
        billingCycle: BillingCycle.MONTHLY,
        amountCents: 3500,
        sortOrder: 1,
      },
    ]);
    expect(plansRepo.find).not.toHaveBeenCalled();
  });

  it("public price list: an empty array when no price group is ready (the site shows its empty state)", async () => {
    getSession.mockResolvedValue(null);
    modulesOff("plans");
    priceGroupsRepo.find.mockResolvedValue([]);
    modalitiesRepo.find.mockResolvedValue([]);
    const res = await request(app.getHttpServer()).get("/api/public/plans");
    expect(res.body).toEqual([]);
  });

  it("«plans» off: creating a training plan is a pt-PT 400", async () => {
    modulesOff("plans");
    const res = await request(app.getHttpServer()).post("/api/admin/plans").send(validPlan);
    expect(res.status).toBe(400);
    expect(res.body.message).toMatch(/módulo «Planos» está desativado/);
    expect(plansRepo.save).not.toHaveBeenCalled();
  });

  it("«plans» off: the admin list only has quota plans; nothing at all without sócios", async () => {
    modulesOff("plans");
    await request(app.getHttpServer()).get("/api/admin/plans").expect(200);
    expect(plansRepo.find).toHaveBeenCalledWith(
      expect.objectContaining({ where: { kind: expect.objectContaining({ _value: [PlanKind.MEMBERSHIP] }) } }),
    );
    plansRepo.find.mockClear();
    modulesOff("plans", "membership");
    const res = await request(app.getHttpServer()).get("/api/admin/plans");
    expect(res.body).toEqual([]);
    expect(plansRepo.find).not.toHaveBeenCalled();
  });

  it.each([
    ["get", "/api/admin/plans"],
    ["get", "/api/admin/plans/p1"],
    ["post", "/api/admin/plans"],
    ["patch", "/api/admin/plans/p1"],
    ["delete", "/api/admin/plans/p1"],
  ] as const)("EDITOR → 403 on %s %s", async (method, path) => {
    asRole(UserRole.EDITOR);
    const res = await request(app.getHttpServer())[method](path).send(validPlan);
    expect(res.status).toBe(403);
    expect(plansRepo.save).not.toHaveBeenCalled();
  });

  it("no session → 401", async () => {
    getSession.mockResolvedValue(null);
    const res = await request(app.getHttpServer()).get("/api/admin/plans");
    expect(res.status).toBe(401);
  });

  describe("GET /api/admin/plans/:id", () => {
    it("ADMIN and SUPER_ADMIN get the plan", async () => {
      for (const role of [UserRole.ADMIN, UserRole.SUPER_ADMIN]) {
        asRole(role);
        plansRepo.findOneBy.mockResolvedValue({ id: "p1", kind: PlanKind.TRAINING });
        const res = await request(app.getHttpServer()).get("/api/admin/plans/p1");
        expect(res.status).toBe(200);
        expect(res.body).toMatchObject({ id: "p1" });
      }
      expect(plansRepo.findOneBy).toHaveBeenCalledWith({ id: "p1" });
    });

    it("404 when the plan does not exist", async () => {
      plansRepo.findOneBy.mockResolvedValue(null);
      const res = await request(app.getHttpServer()).get("/api/admin/plans/missing");
      expect(res.status).toBe(404);
    });

    it("403 when the module of the plan kind is disabled", async () => {
      plansRepo.findOneBy.mockResolvedValue({ id: "p1", kind: PlanKind.TRAINING });
      modules.isEnabled.mockImplementation(async (key: string) => key !== "payments");
      const res = await request(app.getHttpServer()).get("/api/admin/plans/p1");
      expect(res.status).toBe(403);
    });

    it("no session → 401", async () => {
      getSession.mockResolvedValue(null);
      const res = await request(app.getHttpServer()).get("/api/admin/plans/p1");
      expect(res.status).toBe(401);
    });
  });

  it("ADMIN and SUPER_ADMIN may create a TRAINING plan", async () => {
    for (const role of [UserRole.ADMIN, UserRole.SUPER_ADMIN]) {
      asRole(role);
      const res = await request(app.getHttpServer()).post("/api/admin/plans").send(validPlan);
      expect(res.status).toBe(201);
    }
  });

  it("403 when the payments module is disabled (TRAINING plan)", async () => {
    modules.isEnabled.mockImplementation(async (key: string) => key !== "payments");
    const res = await request(app.getHttpServer()).post("/api/admin/plans").send(validPlan);
    expect(res.status).toBe(403);
    expect(res.body.message).toMatch(/payments/);
    expect(plansRepo.save).not.toHaveBeenCalled();
  });

  it("403 when the membership module is disabled (MEMBERSHIP plan)", async () => {
    modules.isEnabled.mockImplementation(async (key: string) => key !== "membership");
    const res = await request(app.getHttpServer())
      .post("/api/admin/plans")
      .send({ ...validPlan, kind: PlanKind.MEMBERSHIP, billingCycle: BillingCycle.ANNUAL });
    expect(res.status).toBe(403);
    expect(res.body.message).toMatch(/membership/);
  });

  it("403 on the list when both billing modules are disabled", async () => {
    modules.isEnabled.mockResolvedValue(false);
    const res = await request(app.getHttpServer()).get("/api/admin/plans");
    expect(res.status).toBe(403);
  });

  it.each([
    ["payments off", "payments", [PlanKind.MEMBERSHIP]],
    ["membership off", "membership", [PlanKind.TRAINING]],
  ])("list without ?kind only returns enabled kinds (%s)", async (_l, off, kinds) => {
    modules.isEnabled.mockImplementation(async (key: string) => key !== off);
    const res = await request(app.getHttpServer()).get("/api/admin/plans");
    expect(res.status).toBe(200);
    const where = plansRepo.find.mock.calls[0][0].where;
    expect(where.kind).toEqual(expect.objectContaining({ _type: "in", _value: kinds }));
  });

  it("list with ?kind of a disabled module → 403", async () => {
    modules.isEnabled.mockImplementation(async (key: string) => key !== "payments");
    const res = await request(app.getHttpServer()).get("/api/admin/plans?kind=TRAINING");
    expect(res.status).toBe(403);
    expect(plansRepo.find).not.toHaveBeenCalled();
  });

  it.each([
    ["name longer than 120", { name: "x".repeat(121) }],
    ["amountCents above the cap", { amountCents: 10_000_001 }],
    ["negative sortOrder", { sortOrder: -1 }],
    ["huge sortOrder", { sortOrder: 2_000_000 }],
  ])("rejects %s with 400 (not a 500 from Postgres)", async (_l, patch) => {
    const res = await request(app.getHttpServer())
      .post("/api/admin/plans")
      .send({ ...validPlan, ...patch });
    expect(res.status).toBe(400);
    expect(plansRepo.save).not.toHaveBeenCalled();
  });

  it("rejects a public MEMBERSHIP plan with 400", async () => {
    const res = await request(app.getHttpServer())
      .post("/api/admin/plans")
      .send({ ...validPlan, kind: PlanKind.MEMBERSHIP, isPublic: true });
    expect(res.status).toBe(400);
  });

  it("rejects an invalid body with 400", async () => {
    const res = await request(app.getHttpServer())
      .post("/api/admin/plans")
      .send({ ...validPlan, amountCents: -1 });
    expect(res.status).toBe(400);
  });
});
