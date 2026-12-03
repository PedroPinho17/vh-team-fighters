import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { INestApplication, ValidationPipe } from "@nestjs/common";
import { Reflector } from "@nestjs/core";
import { Test } from "@nestjs/testing";
import { getRepositoryToken } from "@nestjs/typeorm";
import request from "supertest";
import { Sponsor, SponsorTier, UserRole } from "@vh/database";
import { AdminGuard } from "../auth/auth.guard";
import { RolesGuard } from "../auth/roles.guard";
import { ModuleFlagGuard } from "../modules/module-flag.guard";
import { ModulesService } from "../modules/modules.service";
import { RedisService } from "../redis/redis.service";
import { SponsorsController } from "./sponsors.controller";
import { SponsorsService } from "./sponsors.service";

const { getSession } = vi.hoisted(() => ({
  getSession: vi.fn(),
}));

vi.mock("../auth/auth", () => ({
  auth: {
    api: {
      getSession,
    },
  },
}));

vi.mock("better-auth/node", () => ({
  fromNodeHeaders: (headers: unknown) => headers,
}));

function asRole(role: string) {
  getSession.mockResolvedValue({
    user: { id: `${role}-1`, role, mustChangePassword: false },
    session: {},
  });
}

const fullRow = {
  id: "s1",
  name: "Acme",
  logoUrl: "https://cdn.example/logo.png",
  websiteUrl: "https://acme.example",
  tier: SponsorTier.OURO,
  order: 1,
  active: true,
  amountCents: 50000,
  counterpartNotes: "secreto",
  startsAt: new Date("2026-01-01"),
  endsAt: new Date("2026-12-31"),
  createdAt: new Date("2026-01-01"),
  updatedAt: new Date("2026-01-02"),
};

describe("sponsors HTTP", () => {
  let app: INestApplication;
  const repo = {
    find: vi.fn(),
    findOneBy: vi.fn(),
    save: vi.fn(),
    create: vi.fn((x) => x),
    remove: vi.fn(),
  };
  const redis = { getJson: vi.fn(), setJson: vi.fn(), del: vi.fn() };
  const modules = { isEnabled: vi.fn() };

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      controllers: [SponsorsController],
      providers: [
        Reflector,
        AdminGuard,
        RolesGuard,
        ModuleFlagGuard,
        SponsorsService,
        { provide: getRepositoryToken(Sponsor), useValue: repo },
        { provide: RedisService, useValue: redis },
        { provide: ModulesService, useValue: modules },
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
    modules.isEnabled.mockResolvedValue(true);
    redis.getJson.mockResolvedValue(null);
    redis.setJson.mockResolvedValue(undefined);
    redis.del.mockResolvedValue(undefined);
    repo.find.mockResolvedValue([fullRow]);
    repo.findOneBy.mockResolvedValue({ ...fullRow });
    repo.save.mockImplementation(async (x) => ({ ...fullRow, ...x }));
  });

  it("GET /api/public/sponsors → 404 when module disabled", async () => {
    modules.isEnabled.mockResolvedValue(false);
    const res = await request(app.getHttpServer()).get("/api/public/sponsors");
    expect(res.status).toBe(404);
  });

  it("GET /api/public/sponsors never leaks internal fields", async () => {
    const res = await request(app.getHttpServer()).get("/api/public/sponsors");
    expect(res.status).toBe(200);
    expect(res.body[0]).toMatchObject({
      id: "s1",
      name: "Acme",
      tier: SponsorTier.OURO,
    });
    expect(res.body[0]).not.toHaveProperty("amountCents");
    expect(res.body[0]).not.toHaveProperty("counterpartNotes");
    expect(res.body[0]).not.toHaveProperty("startsAt");
    expect(res.body[0]).not.toHaveProperty("endsAt");
  });

  it("EDITOR list strips internal fields", async () => {
    asRole(UserRole.EDITOR);
    const res = await request(app.getHttpServer()).get("/api/admin/sponsors");
    expect(res.status).toBe(200);
    expect(res.body[0]).not.toHaveProperty("amountCents");
    expect(res.body[0]).toHaveProperty("active", true);
  });

  it("ADMIN list includes internal fields", async () => {
    asRole(UserRole.ADMIN);
    const res = await request(app.getHttpServer()).get("/api/admin/sponsors");
    expect(res.status).toBe(200);
    expect(res.body[0]).toHaveProperty("amountCents", 50000);
    expect(res.body[0]).toHaveProperty("counterpartNotes", "secreto");
  });

  it("EDITOR updating internal fields gets 403", async () => {
    asRole(UserRole.EDITOR);
    const res = await request(app.getHttpServer())
      .put("/api/admin/sponsors/s1")
      .send({
        name: "Acme",
        logoUrl: fullRow.logoUrl,
        tier: SponsorTier.OURO,
        amountCents: 1,
      });
    expect(res.status).toBe(403);
  });

  it("ADMIN can update internal fields", async () => {
    asRole(UserRole.ADMIN);
    const res = await request(app.getHttpServer())
      .put("/api/admin/sponsors/s1")
      .send({
        name: "Acme",
        logoUrl: fullRow.logoUrl,
        tier: SponsorTier.OURO,
        amountCents: 1234,
      });
    expect(res.status).toBe(200);
    expect(res.body).toHaveProperty("amountCents", 1234);
  });

  it("admin sponsors → 403 when module disabled", async () => {
    asRole(UserRole.ADMIN);
    modules.isEnabled.mockResolvedValue(false);
    const res = await request(app.getHttpServer()).get("/api/admin/sponsors");
    expect(res.status).toBe(403);
  });
});
