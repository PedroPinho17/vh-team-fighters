import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { INestApplication } from "@nestjs/common";
import { Reflector } from "@nestjs/core";
import { Test } from "@nestjs/testing";
import { getRepositoryToken } from "@nestjs/typeorm";
import request from "supertest";
import {
  AssociationPost,
  AssociationPostCategory,
  SiteSettings,
  UserRole,
} from "@vh/database";
import { AdminGuard } from "../auth/auth.guard";
import { PermissionGuard } from "../auth/permission.guard";
import { ModuleFlagGuard } from "../modules/module-flag.guard";
import { ContentTranslationsService } from "../content-translations/content-translations.service";
import { ModulesService } from "../modules/modules.service";
import { RedisService } from "../redis/redis.service";
import { AssociacaoController } from "./associacao.controller";
import { AssociacaoService } from "./associacao.service";
import { PublicPushService } from "../push/public-push.service";
import { UpsertAssociationPostDto } from "./associacao.dto";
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

describe("associacao HTTP", () => {
  let app: INestApplication;
  const posts = {
    find: vi.fn(),
    findOneBy: vi.fn(),
    save: vi.fn(),
    create: vi.fn((x) => x),
    remove: vi.fn(),
    createQueryBuilder: vi.fn(),
  };
  const settings = {
    find: vi.fn(),
  };
  const redis = { getJson: vi.fn(), setJson: vi.fn(), del: vi.fn() };
  const modules = { isEnabled: vi.fn() };

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      controllers: [AssociacaoController],
      providers: [
        Reflector,
        AdminGuard,
        PermissionGuard,
        ModuleFlagGuard,
        AssociacaoService,
        { provide: getRepositoryToken(AssociationPost), useValue: posts },
        { provide: getRepositoryToken(SiteSettings), useValue: settings },
        { provide: RedisService, useValue: redis },
        { provide: ModulesService, useValue: modules },
        {
          provide: ContentTranslationsService,
          useValue: { deleteForEntity: vi.fn(), enqueueStaleDeeplRefresh: vi.fn() },
        },
        { provide: PublicPushService, useValue: { announce: vi.fn() } },
      ],
    }).compile();

    app = moduleRef.createNestApplication();
    app.useGlobalPipes(new BodyValidationPipe(UpsertAssociationPostDto));
    await app.init();
  });

  afterAll(async () => {
    await app.close();
  });

  beforeEach(() => {
    vi.clearAllMocks();
    modules.isEnabled.mockResolvedValue(true);
    redis.getJson.mockResolvedValue(null);
    posts.createQueryBuilder.mockReturnValue({
      select: vi.fn().mockReturnValue({ getRawOne: vi.fn().mockResolvedValue({ max: null }) }),
    });
    posts.find.mockResolvedValue([
      {
        id: "p1",
        title: "Noite da Francesinha",
        category: AssociationPostCategory.NOITE_TEMATICA,
        published: true,
      },
    ]);
    settings.find.mockResolvedValue([
      {
        associationHours: "20h",
        associationAddress: "Rua São Roque 214, 4525-099 Várzea/Canedo",
        associationInstagram: "https://www.instagram.com/associacao_vhteamfighters",
        associationWhatsapp: null,
        clubName: "VH Team Fighters",
        associationLogoKey: "branding/assoc.png",
      },
    ]);
  });

  it("GET /api/public/associacao → 404 when association module disabled", async () => {
    modules.isEnabled.mockResolvedValue(false);
    const res = await request(app.getHttpServer()).get("/api/public/associacao");
    expect(res.status).toBe(404);
  });

  it("GET /api/public/associacao returns settings + posts when enabled", async () => {
    const res = await request(app.getHttpServer()).get("/api/public/associacao");
    expect(res.status).toBe(200);
    expect(res.body.association.address).toContain("São Roque");
    expect(res.body.association.logoKey).toBe("branding/assoc.png");
    expect(res.body.posts).toHaveLength(1);
  });

  it("admin associacao → 403 when module disabled", async () => {
    asRole(UserRole.EDITOR);
    modules.isEnabled.mockResolvedValue(false);
    const res = await request(app.getHttpServer()).get("/api/admin/associacao");
    expect(res.status).toBe(403);
  });

  describe("GET /api/admin/associacao/:id", () => {
    it("returns the post (even unpublished) for EDITOR", async () => {
      asRole(UserRole.EDITOR);
      posts.findOneBy.mockResolvedValue({ id: "p1", title: "Noite", published: false });
      const res = await request(app.getHttpServer()).get("/api/admin/associacao/p1");
      expect(res.status).toBe(200);
      expect(res.body).toMatchObject({ id: "p1", published: false });
      expect(posts.findOneBy).toHaveBeenCalledWith({ id: "p1" });
    });

    it("404 when missing", async () => {
      asRole(UserRole.ADMIN);
      posts.findOneBy.mockResolvedValue(null);
      const res = await request(app.getHttpServer()).get("/api/admin/associacao/x");
      expect(res.status).toBe(404);
    });

    it("403 when the association module is disabled", async () => {
      asRole(UserRole.ADMIN);
      modules.isEnabled.mockResolvedValue(false);
      const res = await request(app.getHttpServer()).get("/api/admin/associacao/p1");
      expect(res.status).toBe(403);
    });
  });

  describe("validation (400)", () => {
    const base = { title: "Noite", category: AssociationPostCategory.NOITE_TEMATICA };

    it.each([
      ["eventDate", "amanhã"],
      ["eventDate", "2026-02-30"],
      ["imageUrl", "javascript:alert(1)"],
      ["imageUrl", "data:image/png;base64,AAAA"],
      ["imageUrl", "//evil.example/x.png"],
      ["order", 2.5],
      ["order", -1],
    ])("rejects invalid %s %j", async (field, value) => {
      asRole(UserRole.ADMIN);
      const res = await request(app.getHttpServer())
        .post("/api/admin/associacao")
        .send({ ...base, [field]: value });
      expect(res.status).toBe(400);
      expect(posts.save).not.toHaveBeenCalled();
    });

    it("accepts an ISO date and a site image path, storing the date as a Date", async () => {
      asRole(UserRole.ADMIN);
      posts.save.mockImplementation(async (entity) => ({ id: "p9", ...entity }));
      const res = await request(app.getHttpServer())
        .post("/api/admin/associacao")
        .send({ ...base, eventDate: "2026-12-20T20:00:00.000Z", imageUrl: "/media/assoc/a.jpg" });
      expect(res.status).toBe(201);
      expect(posts.save).toHaveBeenCalledWith(
        expect.objectContaining({ eventDate: new Date("2026-12-20T20:00:00.000Z") }),
      );
    });
  });

  it("PUT preserves omitted optional fields", async () => {
    asRole(UserRole.ADMIN);
    posts.findOneBy.mockResolvedValue({
      id: "p1",
      title: "Noite",
      category: AssociationPostCategory.NOITE_TEMATICA,
      description: "Mantém",
      eventTimeLabel: "20h",
      published: true,
      order: 1,
    });
    posts.save.mockImplementation(async (entity) => entity);
    const res = await request(app.getHttpServer())
      .put("/api/admin/associacao/p1")
      .send({
        title: "Noite atualizada",
        category: AssociationPostCategory.NOITE_TEMATICA,
      });
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({
      title: "Noite atualizada",
      description: "Mantém",
      eventTimeLabel: "20h",
    });
  });
});
