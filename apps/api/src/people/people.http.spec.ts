import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { INestApplication } from "@nestjs/common";
import { Reflector } from "@nestjs/core";
import { Test } from "@nestjs/testing";
import { getRepositoryToken } from "@nestjs/typeorm";
import request from "supertest";
import { Person, UserRole } from "@vh/database";
import { homeFeaturedLimitMessage } from "@vh/shared";
import { AdminGuard } from "../auth/auth.guard";
import { RolesGuard } from "../auth/roles.guard";
import { ContentTranslationsService } from "../content-translations/content-translations.service";
import { RedisService } from "../redis/redis.service";
import { BodyValidationPipe } from "../testing/body-validation.pipe";
import { PeopleController } from "./people.controller";
import { SetPersonHomeFeaturedDto, UpsertPersonDto } from "./people.dto";
import { PERSON_CONSENT_REQUIRED, PeopleService } from "./people.service";
import { PUBLIC_PERSON_SELECT, PUBLIC_PERSON_WHERE } from "./people.public";

const { getSession } = vi.hoisted(() => ({ getSession: vi.fn() }));

vi.mock("../auth/auth", () => ({ auth: { api: { getSession } } }));
vi.mock("better-auth/node", () => ({ fromNodeHeaders: (headers: unknown) => headers }));

function asRole(role: string | null) {
  getSession.mockResolvedValue(
    role ? { user: { id: `${role}-1`, role, mustChangePassword: false }, session: {} } : null,
  );
}

const row = {
  id: "p1",
  role: "COACH",
  name: "Ana",
  bio: "Bio",
  published: true,
  publicationConsent: true,
  featuredOnHome: false,
  sortOrder: 1,
};

describe("people HTTP (consent + «Mostrar na página inicial»)", () => {
  const repo = {
    find: vi.fn(),
    findOneBy: vi.fn(),
    save: vi.fn(),
    create: vi.fn((x) => x),
    remove: vi.fn(),
    count: vi.fn(),
    createQueryBuilder: vi.fn(),
  };
  const redis = { getJson: vi.fn(), setJson: vi.fn(), del: vi.fn() };
  const translations = { deleteForEntity: vi.fn(), enqueueStaleDeeplRefresh: vi.fn() };
  const apps: INestApplication[] = [];
  let upsertApp: INestApplication;
  let toggleApp: INestApplication;
  let publicApp: INestApplication;

  async function makeApp(dto?: new () => unknown) {
    const moduleRef = await Test.createTestingModule({
      controllers: [PeopleController],
      providers: [
        Reflector,
        AdminGuard,
        RolesGuard,
        PeopleService,
        { provide: getRepositoryToken(Person), useValue: repo },
        { provide: RedisService, useValue: redis },
        { provide: ContentTranslationsService, useValue: translations },
      ],
    }).compile();
    const app = moduleRef.createNestApplication();
    if (dto) app.useGlobalPipes(new BodyValidationPipe(dto));
    await app.init();
    apps.push(app);
    return app;
  }

  beforeAll(async () => {
    upsertApp = await makeApp(UpsertPersonDto);
    toggleApp = await makeApp(SetPersonHomeFeaturedDto);
    publicApp = await makeApp();
  });

  afterAll(async () => {
    await Promise.all(apps.map((app) => app.close()));
  });

  beforeEach(() => {
    vi.clearAllMocks();
    repo.findOneBy.mockResolvedValue({ ...row });
    repo.save.mockImplementation(async (x) => ({ ...row, ...x }));
    repo.count.mockResolvedValue(0);
    redis.getJson.mockResolvedValue(null);
    repo.createQueryBuilder.mockReturnValue({
      select: vi.fn().mockReturnValue({ getRawOne: vi.fn().mockResolvedValue({ max: null }) }),
    });
  });

  const patch = (body: unknown) =>
    request(toggleApp.getHttpServer()).patch("/api/admin/people/p1/home").send(body as object);

  it("public list returns only published+consent fields (no consent flag)", async () => {
    const publicRow = {
      id: "p1",
      role: "COACH",
      name: "Ana",
      bio: "Bio",
      photoKey: null,
      weightKg: null,
      titles: [],
      sortOrder: 1,
      featuredOnHome: true,
      modalityId: null,
    };
    repo.find.mockResolvedValue([publicRow]);
    const res = await request(publicApp.getHttpServer()).get("/api/public/people?role=COACH");
    expect(res.status).toBe(200);
    expect(res.body).toEqual([publicRow]);
    expect(repo.find).toHaveBeenCalledWith({
      select: PUBLIC_PERSON_SELECT,
      where: { ...PUBLIC_PERSON_WHERE, role: "COACH" },
      order: { sortOrder: "ASC", name: "ASC" },
    });
    expect(JSON.stringify(res.body)).not.toContain("publicationConsent");
  });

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
    expect(res.body).toMatchObject({ id: "p1", featuredOnHome: true });
  });

  it("a 4th featured coach → 409 with the pt-PT message", async () => {
    asRole(UserRole.EDITOR);
    repo.count.mockResolvedValue(3);
    const res = await patch({ featuredOnHome: true });
    expect(res.status).toBe(409);
    expect(res.body.message).toBe(homeFeaturedLimitMessage("COACH"));
    expect(repo.save).not.toHaveBeenCalled();
  });

  it("PUT publish without consent → 400 with the RGPD message", async () => {
    asRole(UserRole.ADMIN);
    repo.findOneBy.mockResolvedValue({
      ...row,
      published: false,
      publicationConsent: false,
    });
    const res = await request(upsertApp.getHttpServer())
      .put("/api/admin/people/p1")
      .send({
        role: "COACH",
        name: "Ana",
        bio: "Bio",
        published: true,
        publicationConsent: false,
      });
    expect(res.status).toBe(400);
    expect(res.body.message).toBe(PERSON_CONSENT_REQUIRED);
    expect(repo.save).not.toHaveBeenCalled();
  });

  it("a non-boolean featuredOnHome body → 400", async () => {
    asRole(UserRole.EDITOR);
    expect((await patch({ featuredOnHome: "sim" })).status).toBe(400);
    expect((await patch({})).status).toBe(400);
  });
});
