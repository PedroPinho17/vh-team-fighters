import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { INestApplication } from "@nestjs/common";
import { Reflector } from "@nestjs/core";
import { Test } from "@nestjs/testing";
import { getRepositoryToken } from "@nestjs/typeorm";
import request from "supertest";
import { Sponsor, SponsorTier, UserRole } from "@vh/database";
import { AdminGuard } from "../auth/auth.guard";
import { PermissionGuard } from "../auth/permission.guard";
import { ModuleFlagGuard } from "../modules/module-flag.guard";
import { ModulesService } from "../modules/modules.service";
import { RedisService } from "../redis/redis.service";
import { SponsorsController } from "./sponsors.controller";
import { SponsorsService } from "./sponsors.service";
import { UpsertSponsorDto } from "./sponsors.dto";
import { BodyValidationPipe } from "../testing/body-validation.pipe";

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
    session: { authMethod: "passkey" },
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
    createQueryBuilder: vi.fn(),
  };
  const redis = { getJson: vi.fn(), setJson: vi.fn(), del: vi.fn() };
  const modules = { isEnabled: vi.fn() };

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      controllers: [SponsorsController],
      providers: [
        Reflector,
        AdminGuard,
        PermissionGuard,
        ModuleFlagGuard,
        SponsorsService,
        { provide: getRepositoryToken(Sponsor), useValue: repo },
        { provide: RedisService, useValue: redis },
        { provide: ModulesService, useValue: modules },
      ],
    }).compile();

    app = moduleRef.createNestApplication();
    app.useGlobalPipes(new BodyValidationPipe(UpsertSponsorDto));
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
    repo.createQueryBuilder.mockReturnValue({
      select: vi.fn().mockReturnValue({ getRawOne: vi.fn().mockResolvedValue({ max: null }) }),
    });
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

  describe("GET /api/admin/sponsors/:id", () => {
    it("EDITOR gets the restricted shape", async () => {
      asRole(UserRole.EDITOR);
      const res = await request(app.getHttpServer()).get("/api/admin/sponsors/s1");
      expect(res.status).toBe(200);
      expect(res.body).toHaveProperty("name", "Acme");
      expect(res.body).not.toHaveProperty("amountCents");
      expect(res.body).not.toHaveProperty("counterpartNotes");
    });

    it("ADMIN gets internal fields", async () => {
      asRole(UserRole.ADMIN);
      const res = await request(app.getHttpServer()).get("/api/admin/sponsors/s1");
      expect(res.status).toBe(200);
      expect(res.body).toHaveProperty("amountCents", 50000);
    });

    it("404 when missing", async () => {
      asRole(UserRole.ADMIN);
      repo.findOneBy.mockResolvedValue(null);
      const res = await request(app.getHttpServer()).get("/api/admin/sponsors/x");
      expect(res.status).toBe(404);
    });

    it("NONE → 403 and module disabled → 403", async () => {
      asRole(UserRole.NONE);
      expect((await request(app.getHttpServer()).get("/api/admin/sponsors/s1")).status).toBe(403);
      asRole(UserRole.ADMIN);
      modules.isEnabled.mockResolvedValue(false);
      expect((await request(app.getHttpServer()).get("/api/admin/sponsors/s1")).status).toBe(403);
    });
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

  const validBody = { name: "Acme", logoUrl: "/media/sponsors/acme.png", tier: SponsorTier.OURO };

  describe("role gating", () => {
    it("EDITOR creating with internal fields gets 403 and nothing is saved", async () => {
      asRole(UserRole.EDITOR);
      const res = await request(app.getHttpServer())
        .post("/api/admin/sponsors")
        .send({ ...validBody, counterpartNotes: "x" });
      expect(res.status).toBe(403);
      expect(repo.save).not.toHaveBeenCalled();
    });

    it("EDITOR creating without internal fields gets the restricted shape", async () => {
      asRole(UserRole.EDITOR);
      const res = await request(app.getHttpServer()).post("/api/admin/sponsors").send(validBody);
      expect(res.status).toBe(201);
      expect(res.body).not.toHaveProperty("amountCents");
      expect(res.body).not.toHaveProperty("counterpartNotes");
    });

    it("EDITOR DELETE is allowed (site.patrocinadores)", async () => {
      asRole(UserRole.EDITOR);
      const res = await request(app.getHttpServer()).delete("/api/admin/sponsors/s1");
      expect(res.status).toBe(200);
      expect(repo.remove).toHaveBeenCalled();
    });

    it.each([UserRole.ADMIN, UserRole.SUPER_ADMIN])("%s DELETE gets 200", async (role) => {
      asRole(role);
      const res = await request(app.getHttpServer()).delete("/api/admin/sponsors/s1");
      expect(res.status).toBe(200);
      expect(repo.remove).toHaveBeenCalled();
    });

    it("NONE gets 403 on the admin list", async () => {
      asRole(UserRole.NONE);
      const res = await request(app.getHttpServer()).get("/api/admin/sponsors");
      expect(res.status).toBe(403);
    });
  });

  describe("validation (400)", () => {
    beforeEach(() => asRole(UserRole.ADMIN));

    it.each([
      ["logoUrl", "javascript:alert(1)"],
      ["logoUrl", "data:image/svg+xml;base64,PHN2Zz4="],
      ["logoUrl", "//evil.example/logo.png"],
      ["websiteUrl", "javascript:alert(document.cookie)"],
      ["websiteUrl", "/relative-not-allowed-for-websites"],
      ["websiteUrl", "ftp://acme.example"],
      ["websiteUrl", "https://"],
      ["websiteUrl", "java\tscript:alert(1)"],
    ])("rejects unsafe %s %j", async (field, value) => {
      const res = await request(app.getHttpServer())
        .post("/api/admin/sponsors")
        .send({ ...validBody, [field]: value });
      expect(res.status).toBe(400);
      expect(repo.save).not.toHaveBeenCalled();
    });

    it.each([
      ["startsAt", "abc"],
      ["startsAt", "2026-02-30"],
      ["endsAt", "31/12/2026"],
      ["amountCents", 10.5],
      ["amountCents", -1],
      ["amountCents", 2147483648],
      ["order", 1.5],
      ["order", -3],
    ])("rejects invalid %s %j", async (field, value) => {
      const res = await request(app.getHttpServer())
        .post("/api/admin/sponsors")
        .send({ ...validBody, [field]: value });
      expect(res.status).toBe(400);
      expect(repo.save).not.toHaveBeenCalled();
    });

    it("rejects endsAt before startsAt with a pt-PT message", async () => {
      const res = await request(app.getHttpServer())
        .post("/api/admin/sponsors")
        .send({ ...validBody, startsAt: "2026-12-31", endsAt: "2026-01-01" });
      expect(res.status).toBe(400);
      expect(res.body.message).toMatch(/data de fim/);
      expect(repo.save).not.toHaveBeenCalled();
    });

    it("PUT checks the range against the stored date when only one date is sent", async () => {
      // stored startsAt is 2026-01-01
      const res = await request(app.getHttpServer())
        .put("/api/admin/sponsors/s1")
        .send({ ...validBody, endsAt: "2025-06-01" });
      expect(res.status).toBe(400);
      expect(repo.save).not.toHaveBeenCalled();
    });

    it("creates a sponsor whose logo is a presign storage key (201)", async () => {
      // Exactly what /api/admin/media/presign returns for folder "sponsors".
      const key = "sponsors/3f2b8c1e-9d4a-4c7e-8b1f-2a6d5e7c9f01.png";
      const res = await request(app.getHttpServer())
        .post("/api/admin/sponsors")
        .send({ name: "Ginásio Parceiro", logoUrl: key, tier: SponsorTier.PRATA });
      expect(res.status).toBe(201);
      expect(repo.save).toHaveBeenCalledWith(expect.objectContaining({ logoUrl: key }));
    });

    it.each([
      ["sponsors/../secret.png"],
      ["secret/logo.png"],
      ["sponsors/a b.png"],
      ["sponsors/"],
    ])("rejects malformed storage key %j", async (logoUrl) => {
      const res = await request(app.getHttpServer())
        .post("/api/admin/sponsors")
        .send({ ...validBody, logoUrl });
      expect(res.status).toBe(400);
    });

    it("websiteUrl never accepts a storage key", async () => {
      const res = await request(app.getHttpServer())
        .post("/api/admin/sponsors")
        .send({ ...validBody, websiteUrl: "sponsors/x.png" });
      expect(res.status).toBe(400);
    });

    it("accepts https URLs, site paths, ISO dates and integer amounts", async () => {
      const res = await request(app.getHttpServer())
        .post("/api/admin/sponsors")
        .send({
          ...validBody,
          websiteUrl: "https://acme.example/path?x=1",
          amountCents: 2147483647,
          startsAt: "2026-01-01",
          endsAt: "2026-12-31T23:59:59.000Z",
        });
      expect(res.status).toBe(201);
    });
  });

  it("admin sponsors → 403 when module disabled", async () => {
    asRole(UserRole.ADMIN);
    modules.isEnabled.mockResolvedValue(false);
    const res = await request(app.getHttpServer()).get("/api/admin/sponsors");
    expect(res.status).toBe(403);
  });
});
