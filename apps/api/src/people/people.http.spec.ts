import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { INestApplication } from "@nestjs/common";
import { Reflector } from "@nestjs/core";
import { Test } from "@nestjs/testing";
import { getDataSourceToken, getRepositoryToken } from "@nestjs/typeorm";
import request from "supertest";
import {
  Modality,
  Person,
  PersonCredential,
  PersonMilestone,
  PersonModality,
  SiteSettings,
  UserRole,
} from "@vh/database";
import { homeFeaturedLimitMessage } from "@vh/shared";
import { AdminGuard } from "../auth/auth.guard";
import { PermissionGuard } from "../auth/permission.guard";
import { ContentTranslationsService } from "../content-translations/content-translations.service";
import { MediaService } from "../media/media.service";
import { RedisService } from "../redis/redis.service";
import { BodyValidationPipe } from "../testing/body-validation.pipe";
import { PeopleController } from "./people.controller";
import { SetPersonHomeFeaturedDto, UpsertPersonDto } from "./people.dto";
import {
  PERSON_CONSENT_REQUIRED,
  PERSON_PRIMARY_NOT_IN_SELECTION,
  PERSON_PRIMARY_REQUIRED,
  PeopleService,
} from "./people.service";
import { PUBLIC_PERSON_WHERE } from "./people.public";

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
  modalityId: null as string | null,
};

function makeListPublicQb(rows: unknown[]) {
  return {
    select: vi.fn().mockReturnThis(),
    where: vi.fn().mockReturnThis(),
    andWhere: vi.fn().mockReturnThis(),
    innerJoin: vi.fn().mockReturnThis(),
    orderBy: vi.fn().mockReturnThis(),
    addOrderBy: vi.fn().mockReturnThis(),
    getMany: vi.fn().mockResolvedValue(rows),
  };
}

function mockModalityQuery(
  raw: Array<{ personId: string; id: string; name: string; slug: string }> = [],
) {
  return {
    innerJoin: vi.fn().mockReturnThis(),
    select: vi.fn().mockReturnThis(),
    addSelect: vi.fn().mockReturnThis(),
    where: vi.fn().mockReturnThis(),
    orderBy: vi.fn().mockReturnThis(),
    addOrderBy: vi.fn().mockReturnThis(),
    getRawMany: vi.fn().mockResolvedValue(raw),
  };
}

describe("people HTTP (consent + modalidades + «Mostrar na página inicial»)", () => {
  const repo = {
    find: vi.fn(),
    findOneBy: vi.fn(),
    save: vi.fn(),
    create: vi.fn((x) => x),
    remove: vi.fn(),
    count: vi.fn(),
    createQueryBuilder: vi.fn(),
    update: vi.fn(),
  };
  const personModalities = {
    createQueryBuilder: vi.fn(),
    delete: vi.fn(),
    save: vi.fn(),
    create: vi.fn((x) => x),
  };
  const milestones = {
    find: vi.fn().mockResolvedValue([]),
    findBy: vi.fn(),
    findOneBy: vi.fn(),
    save: vi.fn(),
    create: vi.fn((x) => x),
    remove: vi.fn(),
    createQueryBuilder: vi.fn(),
  };
  const credentials = {
    find: vi.fn().mockResolvedValue([]),
    findBy: vi.fn(),
    findOneBy: vi.fn(),
    save: vi.fn(),
    create: vi.fn((x) => x),
    remove: vi.fn(),
    createQueryBuilder: vi.fn(),
  };
  const modalities = { find: vi.fn(), findOne: vi.fn() };
  const siteSettings = { find: vi.fn().mockResolvedValue([]) };
  const media = {
    assertCvObjectValid: vi.fn(),
    tryDeleteCv: vi.fn(),
    tryGetObjectBuffer: vi.fn(),
  };
  const dataSource = {
    transaction: vi.fn(async (cb: (manager: { withRepository: (r: unknown) => unknown }) => unknown) =>
      cb({ withRepository: (r: unknown) => r }),
    ),
  };
  const redis = {
    getJson: vi.fn(),
    setJson: vi.fn(),
    del: vi.fn(),
    client: { keys: vi.fn().mockResolvedValue([]) },
  };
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
        PermissionGuard,
        PeopleService,
        { provide: getRepositoryToken(Person), useValue: repo },
        { provide: getRepositoryToken(PersonModality), useValue: personModalities },
        { provide: getRepositoryToken(PersonMilestone), useValue: milestones },
        { provide: getRepositoryToken(PersonCredential), useValue: credentials },
        { provide: getRepositoryToken(Modality), useValue: modalities },
        { provide: getDataSourceToken(), useValue: dataSource },
        { provide: RedisService, useValue: redis },
        { provide: ContentTranslationsService, useValue: translations },
        { provide: MediaService, useValue: media },
        { provide: getRepositoryToken(SiteSettings), useValue: siteSettings },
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
    repo.save.mockImplementation(async (x) => ({ ...row, ...x, id: row.id }));
    repo.count.mockResolvedValue(0);
    redis.getJson.mockResolvedValue(null);
    redis.client.keys.mockResolvedValue([]);
    personModalities.createQueryBuilder.mockReturnValue(mockModalityQuery());
    personModalities.delete.mockResolvedValue({});
    personModalities.save.mockResolvedValue([]);
    milestones.find.mockResolvedValue([]);
    credentials.find.mockResolvedValue([]);
    milestones.createQueryBuilder.mockReturnValue({
      select: vi.fn().mockReturnValue({ getRawOne: vi.fn().mockResolvedValue({ max: null }) }),
    });
    credentials.createQueryBuilder.mockReturnValue({
      select: vi.fn().mockReturnValue({ getRawOne: vi.fn().mockResolvedValue({ max: null }) }),
    });
    repo.createQueryBuilder.mockImplementation((alias?: string) => {
      if (alias === "p") return makeListPublicQb([]);
      return {
        select: vi.fn().mockReturnValue({ getRawOne: vi.fn().mockResolvedValue({ max: null }) }),
      };
    });
  });

  const patch = (body: unknown) =>
    request(toggleApp.getHttpServer()).patch("/api/admin/people/p1/home").send(body as object);

  it("public list returns only published+consent people (principal modalities first)", async () => {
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
      modalityId: "m2",
    };
    repo.createQueryBuilder.mockReturnValue(makeListPublicQb([publicRow]));
    personModalities.createQueryBuilder.mockReturnValue(
      mockModalityQuery([
        { personId: "p1", id: "m1", name: "Kick", slug: "kick" },
        { personId: "p1", id: "m2", name: "Boxe", slug: "boxe" },
      ]),
    );
    const res = await request(publicApp.getHttpServer()).get("/api/public/people?role=COACH");
    expect(res.status).toBe(200);
    expect(res.body).toEqual([
      expect.objectContaining({
        id: "p1",
        primaryModalityId: "m2",
        modalityIds: ["m2", "m1"],
        modalities: [
          { id: "m2", name: "Boxe", slug: "boxe" },
          { id: "m1", name: "Kick", slug: "kick" },
        ],
      }),
    ]);
    const qb = repo.createQueryBuilder.mock.results[0].value;
    expect(qb.where).toHaveBeenCalledWith("p.published = :published", {
      published: PUBLIC_PERSON_WHERE.published,
    });
    expect(qb.andWhere).toHaveBeenCalledWith("p.publicationConsent = :consent", {
      consent: PUBLIC_PERSON_WHERE.publicationConsent,
    });
    expect(JSON.stringify(res.body)).not.toContain("publicationConsent");
  });

  it("public list filters by modality slug", async () => {
    repo.createQueryBuilder.mockReturnValue(makeListPublicQb([]));
    const res = await request(publicApp.getHttpServer()).get(
      "/api/public/people?role=COACH&modality=boxe",
    );
    expect(res.status).toBe(200);
    const qb = repo.createQueryBuilder.mock.results[0].value;
    expect(qb.innerJoin).toHaveBeenCalled();
  });

  it("POST with several modalities and no principal → 400", async () => {
    asRole(UserRole.ADMIN);
    modalities.find.mockResolvedValue([
      { id: "m1", name: "Boxe", slug: "boxe", order: 1 },
      { id: "m2", name: "Kick", slug: "kick", order: 2 },
    ]);
    const res = await request(upsertApp.getHttpServer())
      .post("/api/admin/people")
      .send({
        role: "COACH",
        name: "Ana",
        bio: "Bio",
        published: false,
        publicationConsent: false,
        modalityIds: ["m1", "m2"],
      });
    expect(res.status).toBe(400);
    expect(res.body.message).toBe(PERSON_PRIMARY_REQUIRED);
  });

  it("POST with principal outside the selection → 400", async () => {
    asRole(UserRole.ADMIN);
    const res = await request(upsertApp.getHttpServer())
      .post("/api/admin/people")
      .send({
        role: "COACH",
        name: "Ana",
        bio: "Bio",
        published: false,
        publicationConsent: false,
        modalityIds: ["m1", "m2"],
        primaryModalityId: "m9",
      });
    expect(res.status).toBe(400);
    expect(res.body.message).toBe(PERSON_PRIMARY_NOT_IN_SELECTION);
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
