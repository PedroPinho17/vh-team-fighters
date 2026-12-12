import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { INestApplication } from "@nestjs/common";
import { Reflector } from "@nestjs/core";
import { Test } from "@nestjs/testing";
import { getRepositoryToken } from "@nestjs/typeorm";
import request from "supertest";
import {
  GraduationRank,
  MemberGraduation,
  MemberModality,
  Modality,
  SlugRedirect,
  TrainingSlot,
  UserRole,
} from "@vh/database";
import { AdminGuard } from "../auth/auth.guard";
import { PermissionGuard } from "../auth/permission.guard";
import { ContentTranslationsService } from "../content-translations/content-translations.service";
import { RedisService } from "../redis/redis.service";
import { SiteContentService } from "../site-content/site-content.service";
import { BodyValidationPipe } from "../testing/body-validation.pipe";
import { ModalitiesController } from "./modalities.controller";
import { SetHomeFeaturedDto, UpsertModalityDto } from "./modalities.dto";
import { MODALITY_FEATURED_LIMIT, ModalitiesService } from "./modalities.service";

const { getSession } = vi.hoisted(() => ({ getSession: vi.fn() }));

vi.mock("../auth/auth", () => ({ auth: { api: { getSession } } }));
vi.mock("better-auth/node", () => ({ fromNodeHeaders: (headers: unknown) => headers }));

function asRole(role: string | null) {
  getSession.mockResolvedValue(
    role ? { user: { id: `${role}-1`, role, mustChangePassword: false }, session: { authMethod: "passkey" } } : null,
  );
}

const row = {
  id: "m1",
  slug: "boxe",
  name: "Boxe",
  order: 1,
  published: true,
  featuredOnHome: false,
};

describe("modalities HTTP («Mostrar na página inicial»)", () => {
  const repo = {
    find: vi.fn(),
    findOneBy: vi.fn(),
    save: vi.fn(),
    create: vi.fn((x) => x),
    remove: vi.fn(),
    count: vi.fn(),
    createQueryBuilder: vi.fn(),
  };
  const siteContent = { invalidatePublic: vi.fn(), getHomeFeaturedMax: vi.fn(async () => 3) };
  const translations = { deleteForEntity: vi.fn(), enqueueStaleDeeplRefresh: vi.fn() };
  const apps: INestApplication[] = [];
  let upsertApp: INestApplication;
  let toggleApp: INestApplication;

  async function makeApp(dto: new () => unknown) {
    const moduleRef = await Test.createTestingModule({
      controllers: [ModalitiesController],
      providers: [
        Reflector,
        AdminGuard,
        PermissionGuard,
        ModalitiesService,
        { provide: getRepositoryToken(Modality), useValue: repo },
        { provide: getRepositoryToken(MemberModality), useValue: { count: vi.fn() } },
        { provide: getRepositoryToken(TrainingSlot), useValue: { update: vi.fn() } },
        { provide: getRepositoryToken(SlugRedirect), useValue: { findOne: vi.fn(), delete: vi.fn() } },
        { provide: getRepositoryToken(GraduationRank), useValue: { count: vi.fn().mockResolvedValue(0) } },
        {
          provide: getRepositoryToken(MemberGraduation),
          useValue: { count: vi.fn().mockResolvedValue(0) },
        },
        { provide: SiteContentService, useValue: siteContent },
        { provide: RedisService, useValue: { del: vi.fn() } },
        { provide: ContentTranslationsService, useValue: translations },
      ],
    }).compile();
    const app = moduleRef.createNestApplication();
    app.useGlobalPipes(new BodyValidationPipe(dto));
    await app.init();
    apps.push(app);
    return app;
  }

  beforeAll(async () => {
    upsertApp = await makeApp(UpsertModalityDto);
    toggleApp = await makeApp(SetHomeFeaturedDto);
  });

  afterAll(async () => {
    await Promise.all(apps.map((app) => app.close()));
  });

  beforeEach(() => {
    vi.clearAllMocks();
    repo.findOneBy.mockResolvedValue({ ...row });
    repo.save.mockImplementation(async (x) => ({ ...row, ...x }));
    repo.count.mockResolvedValue(0);
    repo.createQueryBuilder.mockReturnValue({
      select: vi.fn().mockReturnValue({ getRawOne: vi.fn().mockResolvedValue({ max: null }) }),
    });
  });

  const patch = (body: unknown) =>
    request(toggleApp.getHttpServer()).patch("/api/admin/modalities/m1/home").send(body as object);

  it("no session → 401 and nothing is saved", async () => {
    asRole(null);
    expect((await patch({ featuredOnHome: true })).status).toBe(401);
    expect(repo.save).not.toHaveBeenCalled();
  });

  it("role NONE → 403 and nothing is saved", async () => {
    asRole(UserRole.NONE);
    expect((await patch({ featuredOnHome: true })).status).toBe(403);
    expect(repo.save).not.toHaveBeenCalled();
  });

  it.each([UserRole.EDITOR, UserRole.ADMIN, UserRole.SUPER_ADMIN])("%s can toggle", async (role) => {
    asRole(role);
    const res = await patch({ featuredOnHome: true });
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ id: "m1", featuredOnHome: true });
  });

  it("a 4th featured modality → 409 with the pt-PT message", async () => {
    asRole(UserRole.EDITOR);
    repo.count.mockResolvedValue(3);
    const res = await patch({ featuredOnHome: true });
    expect(res.status).toBe(409);
    expect(res.body.message).toBe(MODALITY_FEATURED_LIMIT);
    expect(repo.save).not.toHaveBeenCalled();
  });

  it("a non-boolean body → 400", async () => {
    asRole(UserRole.EDITOR);
    expect((await patch({ featuredOnHome: "sim" })).status).toBe(400);
    expect((await patch({})).status).toBe(400);
  });

  it("PUT with featuredOnHome over the limit → 409", async () => {
    asRole(UserRole.ADMIN);
    repo.count.mockResolvedValue(3);
    const res = await request(upsertApp.getHttpServer())
      .put("/api/admin/modalities/m1")
      .send({ slug: "boxe", name: "Boxe", featuredOnHome: true });
    expect(res.status).toBe(409);
    expect(res.body.message).toBe(MODALITY_FEATURED_LIMIT);
  });

  it("PUT rejects a non-boolean featuredOnHome → 400", async () => {
    asRole(UserRole.ADMIN);
    const res = await request(upsertApp.getHttpServer())
      .put("/api/admin/modalities/m1")
      .send({ slug: "boxe", name: "Boxe", featuredOnHome: "yes" });
    expect(res.status).toBe(400);
  });
});
