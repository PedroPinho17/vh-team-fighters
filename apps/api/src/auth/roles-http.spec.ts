import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { INestApplication, ValidationPipe } from "@nestjs/common";
import { Reflector } from "@nestjs/core";
import { Test } from "@nestjs/testing";
import { getRepositoryToken } from "@nestjs/typeorm";
import request from "supertest";
import { ModuleFlag } from "@vh/database";
import { AdminGuard } from "./auth.guard";
import { PermissionGuard } from "./permission.guard";
import { ModulesController } from "../modules/modules.controller";
import { ModulesService } from "../modules/modules.service";
import { EnrollmentsController } from "../enrollments/enrollments.controller";
import { EnrollmentsService } from "../enrollments/enrollments.service";
import { ModuleFlagGuard } from "../modules/module-flag.guard";
import { RedisService } from "../redis/redis.service";

const { getSession } = vi.hoisted(() => ({
  getSession: vi.fn(),
}));

vi.mock("./auth", () => ({
  auth: {
    api: {
      getSession,
    },
  },
}));

vi.mock("better-auth/node", () => ({
  fromNodeHeaders: (headers: unknown) => headers,
}));

function asRole(role: string | undefined) {
  getSession.mockResolvedValue({
    user: { id: `${role ?? "anon"}-1`, role, mustChangePassword: false },
    session: { authMethod: "passkey" },
  });
}

/** Real ModulesService (key validation, caching) over a mocked repository + Redis. */
const flagsRepo = {
  find: vi.fn(),
  findOneBy: vi.fn(),
  create: vi.fn((x) => ({ ...x })),
  save: vi.fn(async (x) => ({ ...x, updatedAt: new Date("2026-12-03T00:00:00Z") })),
  createQueryBuilder: vi.fn(() => {
    const chain = {
      insert: () => chain,
      into: () => chain,
      values: () => chain,
      orIgnore: () => chain,
      execute: async () => ({}),
    };
    return chain;
  }),
};
const redis = { getJson: vi.fn(), setJson: vi.fn(), del: vi.fn() };
const enrollments = { listAdmin: vi.fn().mockResolvedValue([]) };

describe("role boundaries over HTTP", () => {
  let app: INestApplication;

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      controllers: [ModulesController, EnrollmentsController],
      providers: [
        Reflector,
        AdminGuard,
        PermissionGuard,
        ModuleFlagGuard,
        ModulesService,
        { provide: getRepositoryToken(ModuleFlag), useValue: flagsRepo },
        { provide: RedisService, useValue: redis },
        { provide: EnrollmentsService, useValue: enrollments },
      ],
    }).compile();

    app = moduleRef.createNestApplication();
    app.useGlobalPipes(
      new ValidationPipe({ whitelist: true, transform: true, forbidNonWhitelisted: true }),
    );
    await app.init();
  });

  afterAll(async () => {
    await app.close();
  });

  beforeEach(() => {
    vi.clearAllMocks();
    redis.getJson.mockResolvedValue(null);
    redis.setJson.mockResolvedValue(undefined);
    redis.del.mockResolvedValue(undefined);
    flagsRepo.find.mockResolvedValue([
      { key: "enrollments", enabled: true },
      { key: "events", enabled: true },
    ]);
    flagsRepo.findOneBy.mockResolvedValue({ key: "events", enabled: true, updatedBy: null });
    enrollments.listAdmin.mockResolvedValue([]);
  });

  describe("GET /api/admin/modules (SUPER_ADMIN only)", () => {
    it.each(["ADMIN", "EDITOR"])("%s gets 403", async (role) => {
      asRole(role);
      const res = await request(app.getHttpServer()).get("/api/admin/modules");
      expect(res.status).toBe(403);
      expect(flagsRepo.find).not.toHaveBeenCalled();
    });

    it("SUPER_ADMIN gets 200 with the flags", async () => {
      asRole("SUPER_ADMIN");
      const res = await request(app.getHttpServer()).get("/api/admin/modules");
      expect(res.status).toBe(200);
      expect(res.body).toEqual([
        { key: "enrollments", enabled: true },
        { key: "events", enabled: true },
      ]);
    });

    it("unauthenticated gets 401", async () => {
      getSession.mockResolvedValue(null);
      const res = await request(app.getHttpServer()).get("/api/admin/modules");
      expect(res.status).toBe(401);
    });
  });

  describe("PATCH /api/admin/modules/:key", () => {
    it.each(["ADMIN", "EDITOR"])("%s gets 403 and nothing is saved", async (role) => {
      asRole(role);
      const res = await request(app.getHttpServer())
        .patch("/api/admin/modules/events")
        .send({ enabled: false });
      expect(res.status).toBe(403);
      expect(flagsRepo.save).not.toHaveBeenCalled();
    });

    it("SUPER_ADMIN gets 200, the flag is saved with updatedBy and caches are cleared", async () => {
      asRole("SUPER_ADMIN");
      const res = await request(app.getHttpServer())
        .patch("/api/admin/modules/events")
        .send({ enabled: false });
      expect(res.status).toBe(200);
      expect(res.body).toMatchObject({ key: "events", enabled: false, updatedBy: "SUPER_ADMIN-1" });
      expect(redis.del).toHaveBeenCalledWith(
        "public:modules",
        "admin:modules",
        "public:site-content",
        ...Array.from({ length: 16 }, (_, i) => `public-chat:context:${i.toString(2).padStart(4, "0")}`),
      );
    });

    it("SUPER_ADMIN gets 404 for an unknown module key", async () => {
      asRole("SUPER_ADMIN");
      const res = await request(app.getHttpServer())
        .patch("/api/admin/modules/bitcoin")
        .send({ enabled: true });
      expect(res.status).toBe(404);
      expect(flagsRepo.save).not.toHaveBeenCalled();
    });
  });

  describe("@Roles(SUPER_ADMIN, ADMIN) route: GET /api/admin/enrollments", () => {
    it.each([
      ["NONE", 403],
      ["EDITOR", 403],
      [undefined, 403],
    ])("role %s gets %i", async (role, status) => {
      asRole(role);
      const res = await request(app.getHttpServer()).get("/api/admin/enrollments");
      expect(res.status).toBe(status);
      expect(enrollments.listAdmin).not.toHaveBeenCalled();
    });

    it.each(["ADMIN", "PRESIDENT", "SUPER_ADMIN"])("%s gets 200", async (role) => {
      asRole(role);
      const res = await request(app.getHttpServer()).get("/api/admin/enrollments");
      expect(res.status).toBe(200);
      expect(enrollments.listAdmin).toHaveBeenCalled();
    });

    it("ADMIN still gets 200 when Redis is down (module check falls back to the database)", async () => {
      asRole("ADMIN");
      redis.getJson.mockRejectedValue(new Error("ECONNREFUSED"));
      redis.setJson.mockRejectedValue(new Error("ECONNREFUSED"));
      const res = await request(app.getHttpServer()).get("/api/admin/enrollments");
      expect(res.status).toBe(200);
    });

    it("returns 403 when the enrollments module is disabled", async () => {
      asRole("ADMIN");
      flagsRepo.find.mockResolvedValue([{ key: "enrollments", enabled: false }]);
      const res = await request(app.getHttpServer()).get("/api/admin/enrollments");
      expect(res.status).toBe(403);
      expect(enrollments.listAdmin).not.toHaveBeenCalled();
    });
  });

  it("GET /api/public/modules is public and returns the full map", async () => {
    getSession.mockResolvedValue(null);
    const res = await request(app.getHttpServer()).get("/api/public/modules");
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ enrollments: true, events: true, payments: false });
  });
});
