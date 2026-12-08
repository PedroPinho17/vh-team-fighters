import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { INestApplication } from "@nestjs/common";
import { Reflector } from "@nestjs/core";
import { Test } from "@nestjs/testing";
import { getRepositoryToken } from "@nestjs/typeorm";
import request from "supertest";
import { BillingCycle, Charge, Member, Plan, PlanKind, UserRole } from "@vh/database";
import { AdminGuard } from "../auth/auth.guard";
import { RolesGuard } from "../auth/roles.guard";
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
    session: {},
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
  const translations = { deleteForEntity: vi.fn(), enqueueStaleDeeplRefresh: vi.fn() };

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      controllers: [PlansController],
      providers: [
        Reflector,
        AdminGuard,
        RolesGuard,
        PlansService,
        { provide: getRepositoryToken(Plan), useValue: plansRepo },
        { provide: getRepositoryToken(Charge), useValue: chargesRepo },
        { provide: getRepositoryToken(Member), useValue: membersRepo },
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
