import "reflect-metadata";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { INestApplication, ValidationPipe } from "@nestjs/common";
import { Reflector } from "@nestjs/core";
import { Test } from "@nestjs/testing";
import request from "supertest";
import { AdminGuard } from "../auth/auth.guard";
import { PermissionGuard } from "../auth/permission.guard";
import { AuditService } from "../billing/audit.service";
import { RedisService } from "../redis/redis.service";
import { ContentTranslationsController } from "./content-translations.controller";
import {
  DeleteTranslationQueryDto,
  GenerateMissingTranslationsDto,
  GenerateTranslationsDto,
  GetTranslationsQueryDto,
  TranslationSummaryQueryDto,
  TranslationsOverviewQueryDto,
  UpsertTranslationDto,
} from "./content-translations.dto";
import { ContentTranslationsService } from "./content-translations.service";
import { DEEPL_NOT_CONFIGURED } from "../translate/translate.service";
import { BULK_GENERATE_RATE_LIMITED } from "./content-translations.controller";

const { getSession } = vi.hoisted(() => ({ getSession: vi.fn() }));

vi.mock("../auth/auth", () => ({ auth: { api: { getSession } } }));
vi.mock("better-auth/node", () => ({ fromNodeHeaders: (headers: unknown) => headers }));

const ROUTES: Array<{ method: "get" | "put" | "delete" | "post"; path: string }> = [
  { method: "get", path: "/api/admin/translations?entityType=post&entityId=p1" },
  { method: "get", path: "/api/admin/translations/overview" },
  { method: "get", path: "/api/admin/translations/summary?entityType=post" },
  { method: "get", path: "/api/admin/translations/deepl-status" },
  { method: "put", path: "/api/admin/translations" },
  { method: "delete", path: "/api/admin/translations?entityType=post&entityId=p1&field=title&locale=en" },
  { method: "post", path: "/api/admin/translations/generate" },
  { method: "post", path: "/api/admin/translations/generate-missing" },
];

const body = { entityType: "post", entityId: "p1", field: "title", locale: "en", value: "Boxing" };

describe("content translations over HTTP", () => {
  let app: INestApplication;
  const service = {
    listByEntity: vi.fn(),
    listStaleMissing: vi.fn(),
    summarizeEntityType: vi.fn(),
    isDeeplConfigured: vi.fn(),
    upsertManual: vi.fn(),
    deleteOverride: vi.fn(),
    resetToAutomatic: vi.fn(),
    generate: vi.fn(),
    generateMissing: vi.fn(),
  };
  const audit = { record: vi.fn() };
  const limiterRedis = { client: null };

  beforeAll(async () => {
    // esbuild (vitest) does not emit decorator metadata, so Nest's ValidationPipe cannot see
    // the DTO classes. Declare what tsc would emit so the real validation (and its 400s) runs.
    const proto = ContentTranslationsController.prototype;
    const declare = (method: string, ...types: unknown[]) =>
      Reflect.defineMetadata("design:paramtypes", types, proto, method);
    declare("list", GetTranslationsQueryDto);
    declare("overview", TranslationsOverviewQueryDto);
    declare("summary", TranslationSummaryQueryDto);
    declare("upsert", UpsertTranslationDto, Object);
    declare("remove", DeleteTranslationQueryDto, Object);
    declare("generate", GenerateTranslationsDto, Object);
    declare("generateMissing", GenerateMissingTranslationsDto, Object);

    const moduleRef = await Test.createTestingModule({
      controllers: [ContentTranslationsController],
      providers: [
        Reflector,
        AdminGuard,
        PermissionGuard,
        { provide: ContentTranslationsService, useValue: service },
        { provide: AuditService, useValue: audit },
        { provide: RedisService, useValue: limiterRedis },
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
    getSession.mockResolvedValue({
      user: { id: "sa-1", role: "SUPER_ADMIN", mustChangePassword: false },
      session: { authMethod: "passkey" },
    });
    service.listByEntity.mockResolvedValue({ items: [] });
    service.listStaleMissing.mockResolvedValue({ items: [], counts: {}, total: 0, limit: 100, offset: 0 });
    service.summarizeEntityType.mockResolvedValue({ entityType: "post", items: {} });
    service.resetToAutomatic.mockResolvedValue({ deleted: 1, regenerated: true, tags: ["posts"] });
    service.isDeeplConfigured.mockReturnValue(true);
    service.upsertManual.mockResolvedValue({ item: {}, tags: ["posts"] });
    service.deleteOverride.mockResolvedValue({ deleted: 1, tags: ["posts"] });
    service.generate.mockResolvedValue({
      generated: 2,
      skipped: 1,
      items: [],
      keptManual: [],
      tags: ["posts"],
    });
    service.generateMissing.mockResolvedValue({
      processedEntities: 1,
      translatedFields: 3,
      skippedManual: 0,
      failedEntities: [],
      remainingEntities: 0,
      tags: ["posts"],
    });
    audit.record.mockResolvedValue({});
  });

  for (const route of ROUTES) {
    it(`${route.method.toUpperCase()} ${route.path} → 401 without a session`, async () => {
      getSession.mockResolvedValue(null);
      const res = await request(app.getHttpServer())[route.method](route.path);
      expect(res.status).toBe(401);
    });

    it(`${route.method.toUpperCase()} ${route.path} → 403 for role NONE`, async () => {
      getSession.mockResolvedValue({
        user: { id: "none-1", role: "NONE", mustChangePassword: false },
        session: { authMethod: "passkey" },
      });
      const res = await request(app.getHttpServer())[route.method](route.path);
      expect(res.status).toBe(403);
    });
  }

  it.each(["EDITOR", "ADMIN", "PRESIDENT"])("%s gets 403 on translations", async (role) => {
    getSession.mockResolvedValue({ user: { id: "u", role, mustChangePassword: false }, session: { authMethod: "passkey" } });
    const server = app.getHttpServer();
    expect((await request(server).get("/api/admin/translations?entityType=post&entityId=p1")).status).toBe(403);
  });

  it("SUPER_ADMIN can read, write and generate", async () => {
    const role = "SUPER_ADMIN";
    getSession.mockResolvedValue({ user: { id: "u", role, mustChangePassword: false }, session: { authMethod: "passkey" } });
    const server = app.getHttpServer();
    expect((await request(server).get("/api/admin/translations?entityType=post&entityId=p1")).status).toBe(200);
    expect((await request(server).get("/api/admin/translations/overview?area=posts&locale=en&status=stale")).status).toBe(200);
    expect((await request(server).put("/api/admin/translations").send(body)).status).toBe(200);
    expect((await request(server).post("/api/admin/translations/generate").send({ entityType: "post", entityId: "p1" })).status).toBe(201);
  });

  it("GET deepl-status tells the UI whether DeepL is configured", async () => {
    const res = await request(app.getHttpServer()).get("/api/admin/translations/deepl-status");
    expect(res.body).toEqual({ configured: true });
    service.isDeeplConfigured.mockReturnValue(false);
    expect((await request(app.getHttpServer()).get("/api/admin/translations/deepl-status")).body).toEqual({
      configured: false,
    });
  });

  it("PUT saves as the session user and writes an audit log", async () => {
    const res = await request(app.getHttpServer()).put("/api/admin/translations").send(body);
    expect(res.status).toBe(200);
    expect(service.upsertManual).toHaveBeenCalledWith(expect.objectContaining(body), "sa-1");
    expect(audit.record).toHaveBeenCalledWith(
      expect.objectContaining({
        action: "content_translation.update",
        entityType: "post",
        entityId: "p1",
        actorUserId: "sa-1",
        actorRole: "SUPER_ADMIN",
        metadata: { field: "title", locale: "en", source: "manual" },
      }),
    );
  });

  it("DELETE removes the override and audits it", async () => {
    const res = await request(app.getHttpServer()).delete(
      "/api/admin/translations?entityType=post&entityId=p1&field=title&locale=en",
    );
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ deleted: 1, tags: ["posts"] });
    expect(service.resetToAutomatic).not.toHaveBeenCalled();
    expect(audit.record).toHaveBeenCalledWith(
      expect.objectContaining({ action: "content_translation.delete", entityType: "post" }),
    );
  });

  it("DELETE ?regenerate=true removes the override and asks DeepL again in one request", async () => {
    const res = await request(app.getHttpServer()).delete(
      "/api/admin/translations?entityType=post&entityId=p1&field=title&locale=en&regenerate=true",
    );
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ deleted: 1, regenerated: true, tags: ["posts"] });
    expect(service.resetToAutomatic).toHaveBeenCalledWith(
      expect.objectContaining({ entityType: "post", field: "title", locale: "en", regenerate: true }),
      "sa-1",
    );
    expect(service.deleteOverride).not.toHaveBeenCalled();
    expect(audit.record).toHaveBeenCalledWith(
      expect.objectContaining({
        action: "content_translation.delete",
        metadata: { field: "title", locale: "en", deleted: 1, regenerated: true },
      }),
    );
  });

  it("DELETE ?regenerate=true answers 200 with regenerated: false when DeepL did not reply", async () => {
    service.resetToAutomatic.mockResolvedValue({
      deleted: 1,
      regenerated: false,
      message: "Tradução manual removida. O DeepL não respondeu.",
      tags: ["posts"],
    });
    const res = await request(app.getHttpServer()).delete(
      "/api/admin/translations?entityType=post&entityId=p1&field=title&locale=en&regenerate=true",
    );
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ regenerated: false, tags: ["posts"] });
    expect(res.body.message).toContain("O DeepL não respondeu");
  });

  it("DELETE ?regenerate=false behaves like a plain delete", async () => {
    await request(app.getHttpServer()).delete(
      "/api/admin/translations?entityType=post&entityId=p1&field=title&locale=en&regenerate=false",
    );
    expect(service.deleteOverride).toHaveBeenCalled();
    expect(service.resetToAutomatic).not.toHaveBeenCalled();
  });

  it("POST generate forwards overwriteManual", async () => {
    await request(app.getHttpServer())
      .post("/api/admin/translations/generate")
      .send({ entityType: "post", entityId: "p1", field: "title", locale: "en", overwriteManual: true });
    expect(service.generate).toHaveBeenCalledWith(
      expect.objectContaining({ overwriteManual: true }),
      "sa-1",
    );
    const bad = await request(app.getHttpServer())
      .post("/api/admin/translations/generate")
      .send({ entityType: "post", entityId: "p1", overwriteManual: "yes" });
    expect(bad.status).toBe(400);
  });

  it("overview forwards limit and offset and rejects bad pages", async () => {
    const server = app.getHttpServer();
    expect((await request(server).get("/api/admin/translations/overview?limit=20&offset=40")).status).toBe(200);
    expect(service.listStaleMissing).toHaveBeenCalledWith(
      expect.objectContaining({ limit: 20, offset: 40 }),
    );
    expect((await request(server).get("/api/admin/translations/overview?limit=0")).status).toBe(400);
    expect((await request(server).get("/api/admin/translations/overview?limit=501")).status).toBe(400);
    expect((await request(server).get("/api/admin/translations/overview?offset=-1")).status).toBe(400);
  });

  it("POST generate audits the counts", async () => {
    const res = await request(app.getHttpServer())
      .post("/api/admin/translations/generate")
      .send({ entityType: "post", entityId: "p1", locale: "fr" });
    expect(res.status).toBe(201);
    expect(audit.record).toHaveBeenCalledWith(
      expect.objectContaining({
        action: "content_translation.generate",
        metadata: { field: null, locale: "fr", generated: 2, skipped: 1, overwriteManual: false },
      }),
    );
  });

  it("an audit failure does not turn a saved translation into an error", async () => {
    audit.record.mockRejectedValue(new Error("audit down"));
    const res = await request(app.getHttpServer()).put("/api/admin/translations").send(body);
    expect(res.status).toBe(200);
  });

  it("rejects unknown entity types, fields, locales and extra properties with 400", async () => {
    const server = app.getHttpServer();
    const put = (patch: object) => request(server).put("/api/admin/translations").send({ ...body, ...patch });
    expect((await put({ entityType: "user" })).status).toBe(400);
    expect((await put({ field: "slug" })).status).toBe(400);
    expect((await put({ locale: "pt" })).status).toBe(400);
    expect((await put({ value: "x".repeat(20001) })).status).toBe(400);
    expect((await put({ extra: true })).status).toBe(400);
    expect(service.upsertManual).not.toHaveBeenCalled();

    expect((await request(server).get("/api/admin/translations?entityType=nope&entityId=1")).status).toBe(400);
    expect((await request(server).get("/api/admin/translations/overview?status=weird")).status).toBe(400);
    expect(
      (await request(server).delete("/api/admin/translations?entityType=post&entityId=p1&field=slug&locale=en")).status,
    ).toBe(400);
    expect(
      (await request(server).post("/api/admin/translations/generate").send({ entityType: "post", entityId: "p1", locale: "de" }))
        .status,
    ).toBe(400);
    expect(service.generate).not.toHaveBeenCalled();
  });

  it("rate limits DeepL generation per user (429)", async () => {
    getSession.mockResolvedValue({
      user: { id: "burst-user", role: "SUPER_ADMIN", mustChangePassword: false },
      session: { authMethod: "passkey" },
    });
    let last = 0;
    for (let i = 0; i < 31; i += 1) {
      last = (
        await request(app.getHttpServer())
          .post("/api/admin/translations/generate")
          .send({ entityType: "post", entityId: "p1" })
      ).status;
    }
    expect(last).toBe(429);
  });

  it("GET summary returns per-entity status and rejects invalid entityType", async () => {
    const server = app.getHttpServer();
    const ok = await request(server).get("/api/admin/translations/summary?entityType=post");
    expect(ok.status).toBe(200);
    expect(service.summarizeEntityType).toHaveBeenCalledWith("post");
    expect((await request(server).get("/api/admin/translations/summary?entityType=nope")).status).toBe(400);
    expect((await request(server).get("/api/admin/translations/summary")).status).toBe(400);
  });

  it("POST generate-missing audits bulk progress and returns the service payload", async () => {
    const res = await request(app.getHttpServer())
      .post("/api/admin/translations/generate-missing")
      .send({ area: "posts", locale: "en", limit: 10 });
    expect(res.status).toBe(201);
    expect(service.generateMissing).toHaveBeenCalledWith(
      expect.objectContaining({ area: "posts", locale: "en", limit: 10 }),
      "sa-1",
    );
    expect(res.body).toMatchObject({ processedEntities: 1, translatedFields: 3, remainingEntities: 0 });
    expect(audit.record).toHaveBeenCalledWith(
      expect.objectContaining({
        action: "content_translation.bulk_generate",
        metadata: expect.objectContaining({
          area: "posts",
          locale: "en",
          processedEntities: 1,
          translatedFields: 3,
          failedCount: 0,
        }),
      }),
    );
  });

  it("POST generate-missing is 503 when DeepL is not configured", async () => {
    service.isDeeplConfigured.mockReturnValue(false);
    const res = await request(app.getHttpServer())
      .post("/api/admin/translations/generate-missing")
      .send({ area: "posts" });
    expect(res.status).toBe(503);
    expect(res.body.message).toBe(DEEPL_NOT_CONFIGURED);
    expect(service.generateMissing).not.toHaveBeenCalled();
  });

  it("rate limits bulk generate-missing per user (429)", async () => {
    getSession.mockResolvedValue({
      user: { id: "bulk-burst", role: "SUPER_ADMIN", mustChangePassword: false },
      session: { authMethod: "passkey" },
    });
    let last = 0;
    let lastBody: { message?: string } = {};
    for (let i = 0; i < 11; i += 1) {
      const res = await request(app.getHttpServer())
        .post("/api/admin/translations/generate-missing")
        .send({ area: "posts" });
      last = res.status;
      lastBody = res.body;
    }
    expect(last).toBe(429);
    expect(lastBody.message).toBe(BULK_GENERATE_RATE_LIMITED);
  });
});
