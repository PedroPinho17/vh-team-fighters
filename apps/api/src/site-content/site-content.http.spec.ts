import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { INestApplication } from "@nestjs/common";
import { Reflector } from "@nestjs/core";
import { Test } from "@nestjs/testing";
import { getRepositoryToken } from "@nestjs/typeorm";
import request from "supertest";
import {
  ContactSettings,
  EmailLayout,
  FaqItem,
  Modality,
  PageContent,
  Person,
  SiteHome,
  SiteSettings,
  UserRole,
} from "@vh/database";
import { AdminGuard } from "../auth/auth.guard";
import { AuditService } from "../billing/audit.service";
import { PermissionGuard } from "../auth/permission.guard";
import { ContentTranslationsService } from "../content-translations/content-translations.service";
import { MediaService } from "../media/media.service";
import { ModulesService } from "../modules/modules.service";
import { RedisService } from "../redis/redis.service";
import { BodyValidationPipe } from "../testing/body-validation.pipe";
import { SiteContentController } from "./site-content.controller";
import { GeocodingService } from "./geocoding.service";
import {
  GeocodeAddressDto,
  UpdatePageContentDto,
  UpdateSiteLimitsDto,
  UpdateSiteSettingsDto,
} from "./site-content.dto";
import { SiteContentService } from "./site-content.service";

const { getSession } = vi.hoisted(() => ({ getSession: vi.fn() }));

vi.mock("../auth/auth", () => ({ auth: { api: { getSession } } }));
vi.mock("better-auth/node", () => ({ fromNodeHeaders: (headers: unknown) => headers }));

function asRole(role: string) {
  getSession.mockResolvedValue({
    user: { id: `${role}-1`, role, mustChangePassword: false },
    session: { authMethod: "passkey" },
  });
}

const settings = { find: vi.fn(), save: vi.fn(), create: vi.fn((x) => x) };
const pages = { find: vi.fn(), findOneBy: vi.fn(), save: vi.fn(), create: vi.fn((x) => x) };
const redis = { getJson: vi.fn(), setJson: vi.fn(), del: vi.fn(), client: null };
const geocoding = { geocodeAddress: vi.fn() };

/** One app per body DTO: Vitest has no decorator metadata (see BodyValidationPipe). */
async function createApp(
  dto:
    | typeof UpdatePageContentDto
    | typeof UpdateSiteSettingsDto
    | typeof UpdateSiteLimitsDto
    | typeof GeocodeAddressDto,
) {
  const moduleRef = await Test.createTestingModule({
    controllers: [SiteContentController],
    providers: [
      Reflector,
      AdminGuard,
      PermissionGuard,
      SiteContentService,
      { provide: GeocodingService, useValue: geocoding },
      { provide: getRepositoryToken(SiteSettings), useValue: settings },
      { provide: getRepositoryToken(PageContent), useValue: pages },
      { provide: getRepositoryToken(Modality), useValue: { find: vi.fn() } },
      { provide: getRepositoryToken(FaqItem), useValue: { find: vi.fn() } },
      {
        provide: getRepositoryToken(SiteHome),
        useValue: { find: vi.fn().mockResolvedValue([{ logoKey: null, faviconKey: null }]) },
      },
      {
        provide: getRepositoryToken(EmailLayout),
        useValue: { find: vi.fn().mockResolvedValue([{ logoKey: null }]) },
      },
      {
        provide: getRepositoryToken(Person),
        useValue: { findOneBy: vi.fn().mockResolvedValue(null) },
      },
      {
        provide: MediaService,
        useValue: {
          assertObjectExists: vi.fn().mockResolvedValue(undefined),
          tryDeleteBrandingIfUnreferenced: vi.fn().mockResolvedValue(undefined),
        },
      },
      { provide: RedisService, useValue: redis },
      { provide: getRepositoryToken(ContactSettings), useValue: { find: vi.fn().mockResolvedValue([]) } },
      { provide: AuditService, useValue: { record: vi.fn() } },
      { provide: ModulesService, useValue: { isEnabled: vi.fn().mockResolvedValue(false) } },
      {
        provide: ContentTranslationsService,
        useValue: { deleteForEntity: vi.fn(), enqueueStaleDeeplRefresh: vi.fn() },
      },
    ],
  }).compile();
  const app = moduleRef.createNestApplication();
  app.useGlobalPipes(new BodyValidationPipe(dto));
  await app.init();
  return app;
}

beforeEach(() => {
  vi.clearAllMocks();
  redis.del.mockResolvedValue(undefined);
  pages.findOneBy.mockResolvedValue({ key: "sobre", title: "Sobre" });
  pages.save.mockImplementation(async (x) => x);
  settings.find.mockResolvedValue([
    {
      id: "s1",
      clubName: "VH Team Fighters",
      headerBrandLine1: "VH TEAM",
      headerBrandLine2: "FIGHTERS",
    },
  ]);
  settings.save.mockImplementation(async (x) => x);
});

describe("PUT /api/admin/pages/:key", () => {
  let app: INestApplication;
  beforeAll(async () => {
    app = await createApp(UpdatePageContentDto);
  });
  afterAll(async () => app.close());

  it("unknown key → 404 and nothing is written", async () => {
    asRole(UserRole.EDITOR);
    const res = await request(app.getHttpServer())
      .put("/api/admin/pages/qualquer-coisa")
      .send({ title: "x" });
    expect(res.status).toBe(404);
    expect(res.body.message).toMatch(/Página desconhecida/);
    expect(pages.save).not.toHaveBeenCalled();
  });

  it("known key → 200 for EDITOR", async () => {
    asRole(UserRole.EDITOR);
    const res = await request(app.getHttpServer())
      .put("/api/admin/pages/sobre")
      .send({ title: "Sobre nós" });
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ key: "sobre", title: "Sobre nós" });
  });

  it("NONE → 403", async () => {
    asRole(UserRole.NONE);
    const res = await request(app.getHttpServer()).put("/api/admin/pages/sobre").send({ title: "x" });
    expect(res.status).toBe(403);
  });
});

describe("/api/admin/site-limits", () => {
  let app: INestApplication;
  beforeAll(async () => {
    app = await createApp(UpdateSiteLimitsDto);
  });
  afterAll(async () => app.close());

  it("GET returns only the limits (defaults when unset), never private fields", async () => {
    asRole(UserRole.EDITOR);
    settings.find.mockResolvedValue([
      { id: "s1", clubName: "VH", enrollmentNotifyEmail: "privado@clube.pt", homeNewsCount: 5 },
    ]);
    const res = await request(app.getHttpServer()).get("/api/admin/site-limits");
    expect(res.status).toBe(200);
    expect(res.body).toEqual({
      associationBarDaysBefore: 7,
      scheduleNoticeDaysAhead: 14,
      homeNewsCount: 5,
      homeEventsCount: 3,
      homeFeaturedMax: 3,
      footerSponsorsMax: 8,
    });
  });

  it("PUT saves the sent limits and clears the public caches", async () => {
    asRole(UserRole.EDITOR);
    const res = await request(app.getHttpServer())
      .put("/api/admin/site-limits")
      .send({ homeEventsCount: 6, footerSponsorsMax: 0 });
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ homeEventsCount: 6, footerSponsorsMax: 0 });
    expect(res.body).not.toHaveProperty("clubName");
    expect(settings.save).toHaveBeenCalledWith(
      expect.objectContaining({ homeEventsCount: 6, footerSponsorsMax: 0 }),
    );
    expect(redis.del).toHaveBeenCalledWith(
      "public:site-content",
      "public:associacao",
      "public:associacao:ementa",
    );
  });

  it("PUT rejects out-of-range values and other settings fields", async () => {
    asRole(UserRole.ADMIN);
    const tooMany = await request(app.getHttpServer())
      .put("/api/admin/site-limits")
      .send({ homeFeaturedMax: 13 });
    expect(tooMany.status).toBe(400);
    const other = await request(app.getHttpServer())
      .put("/api/admin/site-limits")
      .send({ enrollmentNotifyEmail: "x@clube.pt" });
    expect(other.status).toBe(400);
    expect(settings.save).not.toHaveBeenCalled();
  });

  it("NONE → 403", async () => {
    asRole(UserRole.NONE);
    const res = await request(app.getHttpServer()).put("/api/admin/site-limits").send({ homeNewsCount: 4 });
    expect(res.status).toBe(403);
    expect(settings.save).not.toHaveBeenCalled();
  });
});

describe("PUT /api/admin/site-settings", () => {
  let app: INestApplication;
  beforeAll(async () => {
    app = await createApp(UpdateSiteSettingsDto);
  });
  afterAll(async () => app.close());

  it.each([
    ["nav href javascript:", { navigationLinks: [{ href: "javascript:alert(1)", label: "x" }] }],
    ["nav href protocol-relative", { navigationLinks: [{ href: "//evil.example", label: "x" }] }],
    ["nav href data:", { navigationLinks: [{ href: "data:text/html,hi", label: "x" }] }],
    ["Instagram javascript:", { associationInstagram: "javascript:alert(1)" }],
    ["Instagram relative path", { associationInstagram: "/instagram" }],
    ["WhatsApp data:", { associationWhatsapp: "data:text/html,hi" }],
  ])("rejects %s with 400", async (_label, body) => {
    asRole(UserRole.ADMIN);
    const res = await request(app.getHttpServer()).put("/api/admin/site-settings").send(body);
    expect(res.status).toBe(400);
    expect(settings.save).not.toHaveBeenCalled();
  });

  it("accepts site paths and https links, and clears both public caches", async () => {
    asRole(UserRole.ADMIN);
    const res = await request(app.getHttpServer())
      .put("/api/admin/site-settings")
      .send({
        navigationLinks: [
          { href: "/eventos", label: "Eventos" },
          { href: "https://loja.example.pt", label: "Loja" },
        ],
        associationInstagram: "https://www.instagram.com/associacao_vhteamfighters",
        associationWhatsapp: "https://wa.me/351912345678",
      });
    expect(res.status).toBe(200);
    expect(redis.del).toHaveBeenCalledWith(
      "public:site-content",
      "public:associacao",
      "public:associacao:ementa",
    );
  });

  it("rejects ADMIN changing the header brand wordmark with 403", async () => {
    asRole(UserRole.ADMIN);
    const res = await request(app.getHttpServer())
      .put("/api/admin/site-settings")
      .send({ headerBrandLine2: "BOXE" });
    expect(res.status).toBe(403);
    expect(String(res.body.message)).toMatch(/Super Administrador/i);
    expect(settings.save).not.toHaveBeenCalled();
  });

  it("lets SUPER_ADMIN update the header brand wordmark", async () => {
    asRole(UserRole.SUPER_ADMIN);
    const res = await request(app.getHttpServer())
      .put("/api/admin/site-settings")
      .send({ headerBrandLine1: "VH TEAM", headerBrandLine2: "BOXE" });
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({
      headerBrandLine1: "VH TEAM",
      headerBrandLine2: "BOXE",
    });
  });

  it("accepts association latitude/longitude in range", async () => {
    asRole(UserRole.ADMIN);
    const res = await request(app.getHttpServer())
      .put("/api/admin/site-settings")
      .send({ associationLatitude: 40.9927, associationLongitude: -8.4879 });
    expect(res.status).toBe(200);
    expect(settings.save).toHaveBeenCalled();
  });

  it("rejects association latitude out of range with 400", async () => {
    asRole(UserRole.ADMIN);
    const res = await request(app.getHttpServer())
      .put("/api/admin/site-settings")
      .send({ associationLatitude: 91 });
    expect(res.status).toBe(400);
    expect(settings.save).not.toHaveBeenCalled();
  });
});

describe("POST /api/admin/geocode", () => {
  let app: INestApplication;
  beforeAll(async () => {
    app = await createApp(GeocodeAddressDto);
  });
  afterAll(async () => app.close());

  it("returns coordinates for ADMIN", async () => {
    asRole(UserRole.ADMIN);
    geocoding.geocodeAddress.mockResolvedValue({ latitude: 41.1, longitude: -8.5 });
    const res = await request(app.getHttpServer())
      .post("/api/admin/geocode")
      .send({ address: "Rua São Roque 214, Várzea/Canedo" });
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ latitude: 41.1, longitude: -8.5 });
    expect(geocoding.geocodeAddress).toHaveBeenCalledWith(
      "Rua São Roque 214, Várzea/Canedo",
    );
  });

  it("NONE → 403", async () => {
    asRole(UserRole.NONE);
    const res = await request(app.getHttpServer())
      .post("/api/admin/geocode")
      .send({ address: "Rua São Roque 214" });
    expect(res.status).toBe(403);
    expect(geocoding.geocodeAddress).not.toHaveBeenCalled();
  });

  it("rejects a short address with 400", async () => {
    asRole(UserRole.ADMIN);
    const res = await request(app.getHttpServer())
      .post("/api/admin/geocode")
      .send({ address: "ab" });
    expect(res.status).toBe(400);
    expect(geocoding.geocodeAddress).not.toHaveBeenCalled();
  });
});

describe("header-brand helpers", () => {
  it("builds an accessible name from both lines", async () => {
    const { headerBrandAccessibleName, HEADER_BRAND_LINE1_DEFAULT } = await import(
      "./header-brand"
    );
    expect(headerBrandAccessibleName()).toBe("VH TEAM FIGHTERS");
    expect(headerBrandAccessibleName(HEADER_BRAND_LINE1_DEFAULT, "")).toBe("VH TEAM");
  });
});

describe("enrollmentNotifyEmail is Super Admin only (/api/admin/site-settings)", () => {
  let app: INestApplication;
  beforeAll(async () => {
    app = await createApp(UpdateSiteSettingsDto);
  });
  afterAll(async () => app.close());

  beforeEach(() => {
    settings.find.mockResolvedValue([
      { id: "s1", clubName: "VH Team Fighters", enrollmentNotifyEmail: "privado@clube.pt" },
    ]);
  });

  it("GET gives the email to SUPER_ADMIN", async () => {
    asRole(UserRole.SUPER_ADMIN);
    const res = await request(app.getHttpServer()).get("/api/admin/site-settings");
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({
      enrollmentNotifyEmail: "privado@clube.pt",
      enrollmentNotifyReady: true,
    });
  });

  it.each([UserRole.ADMIN, UserRole.EDITOR])("GET hides the email from %s", async (role) => {
    asRole(role);
    const res = await request(app.getHttpServer()).get("/api/admin/site-settings");
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ clubName: "VH Team Fighters" });
    expect(res.body).not.toHaveProperty("enrollmentNotifyEmail");
    expect(res.body).not.toHaveProperty("enrollmentNotifyReady");
    expect(JSON.stringify(res.body)).not.toContain("privado@clube.pt");
  });

  it("PUT by SUPER_ADMIN saves the email", async () => {
    asRole(UserRole.SUPER_ADMIN);
    const res = await request(app.getHttpServer())
      .put("/api/admin/site-settings")
      .send({ enrollmentNotifyEmail: "novo@clube.pt" });
    expect(res.status).toBe(200);
    expect(res.body.enrollmentNotifyEmail).toBe("novo@clube.pt");
    expect(settings.save).toHaveBeenCalledWith(
      expect.objectContaining({ enrollmentNotifyEmail: "novo@clube.pt" }),
    );
  });

  it.each([UserRole.ADMIN, UserRole.EDITOR])("PUT by %s with the email → 403, nothing saved", async (role) => {
    asRole(role);
    for (const value of ["novo@clube.pt", null]) {
      const res = await request(app.getHttpServer())
        .put("/api/admin/site-settings")
        .send({ enrollmentNotifyEmail: value });
      expect(res.status).toBe(403);
    }
    expect(settings.save).not.toHaveBeenCalled();
  });

  it("PUT by ADMIN without the field works and the response has no email", async () => {
    asRole(UserRole.ADMIN);
    const res = await request(app.getHttpServer())
      .put("/api/admin/site-settings")
      .send({ clubName: "VH Novo" });
    expect(res.status).toBe(200);
    expect(res.body.clubName).toBe("VH Novo");
    expect(res.body).not.toHaveProperty("enrollmentNotifyEmail");
    expect(settings.save).toHaveBeenCalledWith(
      expect.objectContaining({ enrollmentNotifyEmail: "privado@clube.pt" }),
    );
  });
});
