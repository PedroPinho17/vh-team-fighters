import { beforeAll, afterAll, describe, expect, it, vi } from "vitest";
import { INestApplication, ValidationPipe } from "@nestjs/common";
import { Reflector } from "@nestjs/core";
import { Test } from "@nestjs/testing";
import request from "supertest";
import { AdminGuard, AuthGuard } from "./auth.guard";
import { PermissionGuard } from "./permission.guard";
import { MediaController } from "../media/media.controller";
import { MediaService } from "../media/media.service";
import { EnrollmentsController } from "../enrollments/enrollments.controller";
import { EnrollmentsService } from "../enrollments/enrollments.service";
import { PeopleController } from "../people/people.controller";
import { PeopleService } from "../people/people.service";
import { PostsController } from "../posts/posts.controller";
import { PostsService } from "../posts/posts.service";
import { EventsController } from "../events/events.controller";
import { EventsService } from "../events/events.service";
import { GalleryController } from "../gallery/gallery.controller";
import { GalleryService } from "../gallery/gallery.service";
import { ScheduleController } from "../schedule/schedule.controller";
import { ScheduleService } from "../schedule/schedule.service";
import { HomeController } from "../home/home.controller";
import { HomeService } from "../home/home.service";
import { ContactController } from "../contact/contact.controller";
import { ContactService } from "../contact/contact.service";
import { ModulesController } from "../modules/modules.controller";
import { ModulesService } from "../modules/modules.service";
import { ModuleFlagGuard } from "../modules/module-flag.guard";
import { SiteContentController } from "../site-content/site-content.controller";
import { SiteContentService } from "../site-content/site-content.service";
import { GeocodingService } from "../site-content/geocoding.service";
import { ModalitiesController } from "../modalities/modalities.controller";
import { ModalitiesService } from "../modalities/modalities.service";
import { FaqController } from "../faq/faq.controller";
import { FaqService } from "../faq/faq.service";
import { AssociacaoController } from "../associacao/associacao.controller";
import { AssociacaoService } from "../associacao/associacao.service";
import { SponsorsController } from "../sponsors/sponsors.controller";
import { SponsorsService } from "../sponsors/sponsors.service";
import { PlansController } from "../plans/plans.controller";
import { PlansService } from "../plans/plans.service";
import { MembersController } from "../members/members.controller";
import { MembersService } from "../members/members.service";
import { MemberGdprService } from "../members/member-gdpr.service";
import { ChargesController } from "../charges/charges.controller";
import { ChargesService } from "../charges/charges.service";
import { BillingSettingsController } from "../billing/billing-settings.controller";
import { BillingSettingsService } from "../billing/billing-settings.service";
import { PaymentsController } from "../payments/payments.controller";
import { PaymentReceiptService } from "../payments/payment-receipt.service";
import { PaymentsService } from "../payments/payments.service";
import { RemindersController } from "../reminders/reminders.controller";
import { RemindersService } from "../reminders/reminders.service";
import { AuditController } from "../audit/audit.controller";
import { AuditService } from "../billing/audit.service";
import { HistoryController } from "../history/history.controller";
import { HistoryService } from "../history/history.service";
import { ContentTranslationsController } from "../content-translations/content-translations.controller";
import { ContentTranslationsService } from "../content-translations/content-translations.service";
import { UsersController } from "../users/users.controller";
import { UsersService } from "../users/users.service";
import { NavController } from "../nav/nav.controller";
import { NavService } from "../nav/nav.service";
import { CustomPagesController } from "../custom-pages/custom-pages.controller";
import { CustomPagesService } from "../custom-pages/custom-pages.service";
import { RedisService } from "../redis/redis.service";
import { getDataSourceToken, getRepositoryToken } from "@nestjs/typeorm";
import { Account, Passkey, User } from "@vh/database";
import { MeController } from "./me.controller";

const { getSession } = vi.hoisted(() => ({
  getSession: vi.fn(),
}));

vi.mock("./auth", () => ({
  auth: {
    api: {
      getSession,
      changePassword: vi.fn().mockResolvedValue({
        headers: { getSetCookie: () => [], get: () => null },
        response: { ok: true },
      }),
    },
  },
}));

vi.mock("better-auth/node", () => ({
  fromNodeHeaders: (headers: unknown) => headers,
}));

/** Every /api/admin/* route — must return 401 without a session. */
const ADMIN_ROUTES: Array<{ method: "get" | "post" | "put" | "patch" | "delete"; path: string }> =
  [
    { method: "post", path: "/api/admin/me/change-password" },
    { method: "get", path: "/api/admin/me" },
    { method: "patch", path: "/api/admin/me" },
    { method: "get", path: "/api/admin/me/auth-methods" },
    { method: "post", path: "/api/admin/me/passkeys/registered" },
    { method: "patch", path: "/api/admin/me/passkeys/x" },
    { method: "delete", path: "/api/admin/me/passkeys/x" },
    { method: "post", path: "/api/admin/media/presign" },
    { method: "get", path: "/api/admin/enrollments" },
    { method: "get", path: "/api/admin/enrollments/x" },
    { method: "get", path: "/api/admin/enrollments/pending-count" },
    { method: "post", path: "/api/admin/enrollments" },
    { method: "patch", path: "/api/admin/enrollments/x" },
    { method: "delete", path: "/api/admin/enrollments/x" },
    { method: "patch", path: "/api/admin/enrollments/x/status" },
    { method: "post", path: "/api/admin/enrollments/x/retry" },
    { method: "get", path: "/api/admin/enrollments/x/gdpr-export" },
    { method: "post", path: "/api/admin/enrollments/x/gdpr-erase" },
    { method: "get", path: "/api/admin/people" },
    { method: "get", path: "/api/admin/people/x" },
    { method: "post", path: "/api/admin/people" },
    { method: "put", path: "/api/admin/people/x" },
    { method: "delete", path: "/api/admin/people/x" },
    { method: "get", path: "/api/admin/people/x/milestones" },
    { method: "post", path: "/api/admin/people/x/milestones" },
    { method: "put", path: "/api/admin/people/x/milestones/reorder" },
    { method: "put", path: "/api/admin/people/x/milestones/m1" },
    { method: "delete", path: "/api/admin/people/x/milestones/m1" },
    { method: "post", path: "/api/admin/people/x/credentials" },
    { method: "put", path: "/api/admin/people/x/credentials/reorder" },
    { method: "put", path: "/api/admin/people/x/credentials/c1" },
    { method: "delete", path: "/api/admin/people/x/credentials/c1" },
    { method: "post", path: "/api/admin/people/x/cv/confirm" },
    { method: "delete", path: "/api/admin/people/x/cv" },
    { method: "get", path: "/api/admin/posts" },
    { method: "get", path: "/api/admin/posts/x" },
    { method: "post", path: "/api/admin/posts" },
    { method: "put", path: "/api/admin/posts/x" },
    { method: "delete", path: "/api/admin/posts/x" },
    { method: "get", path: "/api/admin/events" },
    { method: "get", path: "/api/admin/events/x" },
    { method: "post", path: "/api/admin/events" },
    { method: "put", path: "/api/admin/events/x" },
    { method: "delete", path: "/api/admin/events/x" },
    { method: "get", path: "/api/admin/gallery" },
    { method: "get", path: "/api/admin/gallery/x" },
    { method: "post", path: "/api/admin/gallery" },
    { method: "put", path: "/api/admin/gallery/x" },
    { method: "delete", path: "/api/admin/gallery/x" },
    { method: "get", path: "/api/admin/schedule" },
    { method: "get", path: "/api/admin/schedule/x" },
    { method: "post", path: "/api/admin/schedule" },
    { method: "put", path: "/api/admin/schedule/x" },
    { method: "delete", path: "/api/admin/schedule/x" },
    { method: "get", path: "/api/admin/home" },
    { method: "put", path: "/api/admin/home" },
    { method: "get", path: "/api/admin/contact" },
    { method: "put", path: "/api/admin/contact" },
    { method: "get", path: "/api/admin/modules" },
    { method: "patch", path: "/api/admin/modules/events" },
    { method: "get", path: "/api/admin/site-settings" },
    { method: "put", path: "/api/admin/site-settings" },
    { method: "post", path: "/api/admin/geocode" },
    { method: "get", path: "/api/admin/pages" },
    { method: "get", path: "/api/admin/pages/sobre" },
    { method: "put", path: "/api/admin/pages/sobre" },
    { method: "get", path: "/api/admin/modalities" },
    { method: "get", path: "/api/admin/modalities/x" },
    { method: "post", path: "/api/admin/modalities" },
    { method: "put", path: "/api/admin/modalities/x" },
    { method: "delete", path: "/api/admin/modalities/x" },
    { method: "get", path: "/api/admin/faq" },
    { method: "get", path: "/api/admin/faq/x" },
    { method: "post", path: "/api/admin/faq" },
    { method: "put", path: "/api/admin/faq/x" },
    { method: "delete", path: "/api/admin/faq/x" },
    { method: "get", path: "/api/admin/associacao" },
    { method: "get", path: "/api/admin/associacao/x" },
    { method: "post", path: "/api/admin/associacao" },
    { method: "put", path: "/api/admin/associacao/x" },
    { method: "delete", path: "/api/admin/associacao/x" },
    { method: "get", path: "/api/admin/sponsors" },
    { method: "get", path: "/api/admin/sponsors/x" },
    { method: "post", path: "/api/admin/sponsors" },
    { method: "put", path: "/api/admin/sponsors/x" },
    { method: "delete", path: "/api/admin/sponsors/x" },
    { method: "get", path: "/api/admin/plans" },
    { method: "get", path: "/api/admin/plans/x" },
    { method: "post", path: "/api/admin/plans" },
    { method: "patch", path: "/api/admin/plans/x" },
    { method: "delete", path: "/api/admin/plans/x" },
    { method: "get", path: "/api/admin/members" },
    { method: "get", path: "/api/admin/members/x" },
    { method: "get", path: "/api/admin/members/x/history" },
    { method: "get", path: "/api/admin/members/x/gdpr-export" },
    { method: "post", path: "/api/admin/members/x/anonymise" },
    { method: "put", path: "/api/admin/members/x/publication-consent" },
    { method: "post", path: "/api/admin/members" },
    { method: "patch", path: "/api/admin/members/x" },
    { method: "delete", path: "/api/admin/members/x" },
    { method: "get", path: "/api/admin/members/pricing" },
    { method: "post", path: "/api/admin/charges/generate" },
    { method: "post", path: "/api/admin/charges/ensure-monthly" },
    { method: "post", path: "/api/admin/charges/pay-member" },
    { method: "get", path: "/api/admin/charges" },
    { method: "get", path: "/api/admin/charges/summary" },
    { method: "get", path: "/api/admin/charges/export" },
    { method: "post", path: "/api/admin/charges/one-off" },
    { method: "patch", path: "/api/admin/charges/x" },
    { method: "delete", path: "/api/admin/charges/x" },
    { method: "patch", path: "/api/admin/charges/x/override" },
    { method: "patch", path: "/api/admin/charges/x/waive" },
    { method: "post", path: "/api/admin/charges/x/payments" },
    { method: "get", path: "/api/admin/billing-settings" },
    { method: "put", path: "/api/admin/billing-settings" },
    { method: "patch", path: "/api/admin/billing-settings/modalities/x/price-group" },
    { method: "get", path: "/api/admin/price-groups" },
    { method: "post", path: "/api/admin/price-groups" },
    { method: "patch", path: "/api/admin/price-groups/x" },
    { method: "delete", path: "/api/admin/price-groups/x" },
    { method: "get", path: "/api/admin/payments" },
    { method: "patch", path: "/api/admin/payments/x" },
    { method: "delete", path: "/api/admin/payments/x" },
    { method: "post", path: "/api/admin/reminders/run" },
    { method: "get", path: "/api/admin/audit-logs" },
    { method: "get", path: "/api/admin/history" },
    { method: "put", path: "/api/admin/history" },
    { method: "post", path: "/api/admin/history/milestones" },
    { method: "put", path: "/api/admin/history/milestones/reorder" },
    { method: "put", path: "/api/admin/history/milestones/x" },
    { method: "delete", path: "/api/admin/history/milestones/x" },
    { method: "get", path: "/api/admin/translations" },
    { method: "get", path: "/api/admin/translations/overview" },
    { method: "get", path: "/api/admin/translations/deepl-status" },
    { method: "put", path: "/api/admin/translations" },
    { method: "delete", path: "/api/admin/translations" },
    { method: "post", path: "/api/admin/translations/generate" },
    { method: "get", path: "/api/admin/users" },
    { method: "get", path: "/api/admin/users/x" },
    { method: "post", path: "/api/admin/users" },
    { method: "patch", path: "/api/admin/users/x" },
    { method: "delete", path: "/api/admin/users/x" },
    { method: "post", path: "/api/admin/users/x/reset-password" },
    { method: "get", path: "/api/admin/nav" },
    { method: "get", path: "/api/admin/nav/page-options" },
    { method: "get", path: "/api/admin/nav/x" },
    { method: "post", path: "/api/admin/nav" },
    { method: "patch", path: "/api/admin/nav/x" },
    { method: "put", path: "/api/admin/nav/reorder" },
    { method: "delete", path: "/api/admin/nav/x" },
    { method: "get", path: "/api/admin/custom-pages" },
    { method: "get", path: "/api/admin/custom-pages/x" },
    { method: "post", path: "/api/admin/custom-pages" },
    { method: "patch", path: "/api/admin/custom-pages/x" },
    { method: "delete", path: "/api/admin/custom-pages/x" },
  ];

const HISTORY_ADMIN_ROUTES = ADMIN_ROUTES.filter((r) => r.path.startsWith("/api/admin/history"));
const NAV_ADMIN_ROUTES = ADMIN_ROUTES.filter((r) => r.path.startsWith("/api/admin/nav"));
const SMART_BILLING_ADMIN_ROUTES = ADMIN_ROUTES.filter(
  (r) =>
    r.path.startsWith("/api/admin/billing-settings") ||
    r.path.startsWith("/api/admin/price-groups") ||
    r.path === "/api/admin/charges/ensure-monthly" ||
    r.path === "/api/admin/charges/pay-member" ||
    r.path.endsWith("/override"),
);
const TRANSLATION_ADMIN_ROUTES = ADMIN_ROUTES.filter((r) =>
  r.path.startsWith("/api/admin/translations"),
);
const ME_ROUTES = ADMIN_ROUTES.filter(
  (r) => r.path === "/api/admin/me" || r.path.startsWith("/api/admin/me/"),
);
const ME_ADMIN_GUARD_ROUTES = ME_ROUTES.filter(
  (r) => !(r.method === "post" && r.path === "/api/admin/me/change-password"),
);

describe("admin routes HTTP guards", () => {
  let app: INestApplication;

  beforeAll(async () => {
    getSession.mockResolvedValue(null);
    const stub = () => ({});
    const moduleRef = await Test.createTestingModule({
      controllers: [
        MeController,
        MediaController,
        EnrollmentsController,
        PeopleController,
        PostsController,
        EventsController,
        GalleryController,
        ScheduleController,
        HomeController,
        ContactController,
        ModulesController,
        SiteContentController,
        ModalitiesController,
        FaqController,
        AssociacaoController,
        SponsorsController,
        PlansController,
        MembersController,
        ChargesController,
        BillingSettingsController,
        PaymentsController,
        RemindersController,
        AuditController,
        HistoryController,
        ContentTranslationsController,
        UsersController,
        NavController,
        CustomPagesController,
      ],
      providers: [
        Reflector,
        AuthGuard,
        AdminGuard,
        PermissionGuard,
        ModuleFlagGuard,
        { provide: ModulesService, useValue: { isEnabled: vi.fn().mockResolvedValue(true) } },
        { provide: MediaService, useValue: { createPresignedUpload: stub, tryDeleteAvatar: stub, deleteObject: stub } },
        { provide: EnrollmentsService, useValue: { listAdmin: stub, create: stub, getById: stub, createAdmin: stub, updateAdmin: stub, removeAdmin: stub } },
        {
          provide: PeopleService,
          useValue: {
            listAdmin: stub,
            get: stub,
            create: stub,
            update: stub,
            remove: stub,
            listMilestones: stub,
            createMilestone: stub,
            updateMilestone: stub,
            removeMilestone: stub,
            reorderMilestones: stub,
            createCredential: stub,
            updateCredential: stub,
            removeCredential: stub,
            reorderCredentials: stub,
            confirmCv: stub,
            removeCv: stub,
          },
        },
        { provide: PostsService, useValue: { listAdmin: stub, getAdmin: stub, create: stub, update: stub, remove: stub } },
        { provide: EventsService, useValue: { listAdmin: stub, getAdmin: stub, create: stub, update: stub, remove: stub } },
        { provide: GalleryService, useValue: { listAdmin: stub, getAdmin: stub, create: stub, update: stub, remove: stub } },
        { provide: ScheduleService, useValue: { listAdmin: stub, getAdmin: stub, create: stub, update: stub, remove: stub } },
        { provide: HomeService, useValue: { getAdmin: stub, update: stub } },
        { provide: ContactService, useValue: { getAdmin: stub, update: stub } },
        {
          provide: SiteContentService,
          useValue: {
            getSettingsAdmin: stub,
            updateSettings: stub,
            listPagesAdmin: stub,
            getPageAdmin: stub,
            upsertPage: stub,
          },
        },
        { provide: GeocodingService, useValue: { geocodeAddress: stub } },
        {
          provide: ModalitiesService,
          useValue: { listAdmin: stub, getAdmin: stub, create: stub, update: stub, remove: stub },
        },
        {
          provide: FaqService,
          useValue: { listAdmin: stub, getAdmin: stub, create: stub, update: stub, remove: stub },
        },
        {
          provide: AssociacaoService,
          useValue: { listAdmin: stub, getAdmin: stub, create: stub, update: stub, remove: stub },
        },
        {
          provide: SponsorsService,
          useValue: { listAdmin: stub, getAdmin: stub, create: stub, update: stub, remove: stub },
        },
        {
          provide: PlansService,
          useValue: { listPublic: stub, listAdmin: stub, getAdmin: stub, create: stub, patch: stub, remove: stub },
        },
        { provide: MemberGdprService, useValue: { export: stub, anonymise: stub, setPublicationConsent: stub } },
        {
          provide: MembersService,
          useValue: {
            list: stub,
            get: stub,
            create: stub,
            patch: stub,
            remove: stub,
          },
        },
        {
          provide: ChargesService,
          useValue: {
            generate: stub,
            ensureMonthly: stub,
            recordMemberPayment: stub,
            overrideAmount: stub,
            list: stub,
            summary: stub,
            exportCharges: stub,
            waive: stub,
            recordPayment: stub,
            createOneOff: stub,
            update: stub,
            remove: stub,
          },
        },
        {
          provide: BillingSettingsService,
          useValue: {
            getSettings: stub,
            putSettings: stub,
            patchModalityPriceGroup: stub,
            listPriceGroups: stub,
            createPriceGroup: stub,
            patchPriceGroup: stub,
            deletePriceGroup: stub,
          },
        },
        {
          provide: PaymentsService,
          useValue: { list: stub, voidPayment: stub, updatePayment: stub },
        },
        {
          provide: PaymentReceiptService,
          useValue: { buildForCharge: stub, tryBuildAttachment: stub },
        },
        { provide: RemindersService, useValue: { run: stub } },
        { provide: AuditService, useValue: { list: stub, record: stub } },
        {
          provide: HistoryService,
          useValue: {
            getAdmin: stub,
            updateMeta: stub,
            createMilestone: stub,
            reorder: stub,
            updateMilestone: stub,
            removeMilestone: stub,
          },
        },
        {
          provide: ContentTranslationsService,
          useValue: {
            listByEntity: stub,
            listStaleMissing: stub,
            isDeeplConfigured: stub,
            upsertManual: stub,
            deleteOverride: stub,
            generate: stub,
          },
        },
        {
          provide: UsersService,
          useValue: { list: stub, get: stub, create: stub, update: stub, remove: stub, resetPassword: stub },
        },
        {
          provide: NavService,
          useValue: {
            listPublic: stub,
            listAdmin: stub,
            getAdmin: stub,
            create: stub,
            update: stub,
            remove: stub,
            reorder: stub,
          },
        },
        {
          provide: CustomPagesService,
          useValue: {
            listAdmin: stub,
            getAdmin: stub,
            create: stub,
            update: stub,
            remove: stub,
            listPublishedPublic: stub,
            getPublishedBySlug: stub,
            listNavPageOptions: stub,
          },
        },
        { provide: RedisService, useValue: { client: null } },
        {
          provide: getRepositoryToken(User),
          useValue: { update: stub, findOne: stub, save: stub },
        },
        {
          provide: getRepositoryToken(Account),
          useValue: { findOne: stub },
        },
        {
          provide: getRepositoryToken(Passkey),
          useValue: { findOne: stub, count: stub, save: stub, delete: stub },
        },
        {
          provide: getDataSourceToken(),
          useValue: {
            transaction: vi.fn(async (work: (m: unknown) => unknown) =>
              work({
                findOne: stub,
                count: stub,
                delete: stub,
              }),
            ),
          },
        },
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

  it("covers every known admin route", () => {
    expect(ADMIN_ROUTES.length).toBeGreaterThanOrEqual(30);
  });

  for (const route of ADMIN_ROUTES) {
    it(`${route.method.toUpperCase()} ${route.path} → 401 without session`, async () => {
      getSession.mockResolvedValue(null);
      const res = await request(app.getHttpServer())[route.method](route.path);
      expect(res.status).toBe(401);
    });
  }

  it("POST /api/admin/me/change-password → 403 for a deactivated user (AuthGuard)", async () => {
    getSession.mockResolvedValue({
      user: { id: "u1", role: "ADMIN", mustChangePassword: true, active: false },
      session: { authMethod: "passkey" },
    });
    const res = await request(app.getHttpServer())
      .post("/api/admin/me/change-password")
      .send({ currentPassword: "OldPassword12!", newPassword: "NewPassword12!" });
    expect(res.status).toBe(403);
    expect(res.body.message).toBe("Conta desativada.");
  });

  it("covers all me profile routes", () => {
    expect(ME_ROUTES).toHaveLength(7);
    expect(ME_ADMIN_GUARD_ROUTES).toHaveLength(6);
  });

  describe("me routes reject role NONE", () => {
    for (const route of ME_ROUTES) {
      it(`${route.method.toUpperCase()} ${route.path} → 403 for role NONE`, async () => {
        getSession.mockResolvedValue({
          user: { id: "none-1", role: "NONE", mustChangePassword: false, active: true },
          session: { authMethod: "passkey" },
        });
        const res = await request(app.getHttpServer())[route.method](route.path).send({});
        expect(res.status).toBe(403);
      });
    }
  });

  describe("me routes reject deactivated accounts", () => {
    for (const route of ME_ROUTES) {
      it(`${route.method.toUpperCase()} ${route.path} → 403 when active is false`, async () => {
        getSession.mockResolvedValue({
          user: { id: "off-1", role: "ADMIN", mustChangePassword: false, active: false },
          session: { authMethod: "passkey" },
        });
        const res = await request(app.getHttpServer())[route.method](route.path).send({});
        expect(res.status).toBe(403);
      });
    }
  });

  describe("me AdminGuard routes reject mustChangePassword", () => {
    for (const route of ME_ADMIN_GUARD_ROUTES) {
      it(`${route.method.toUpperCase()} ${route.path} → 403 when mustChangePassword`, async () => {
        getSession.mockResolvedValue({
          user: { id: "mcp-1", role: "EDITOR", mustChangePassword: true, active: true },
          session: { authMethod: "passkey" },
        });
        const res = await request(app.getHttpServer())[route.method](route.path).send({});
        expect(res.status).toBe(403);
      });
    }

    it("POST /api/admin/me/change-password stays reachable with mustChangePassword", async () => {
      getSession.mockResolvedValue({
        user: { id: "mcp-1", role: "EDITOR", mustChangePassword: true, active: true },
        session: { authMethod: "passkey" },
      });
      const res = await request(app.getHttpServer())
        .post("/api/admin/me/change-password")
        .send({ currentPassword: "OldPassword12!", newPassword: "NewPassword12!" });
      expect(res.status).not.toBe(401);
      expect(res.status).not.toBe(403);
    });
  });

  describe("me routes allow EDITOR past the guards", () => {
    for (const route of ME_ROUTES) {
      it(`${route.method.toUpperCase()} ${route.path} is not 401/403 for EDITOR`, async () => {
        getSession.mockResolvedValue({
          user: { id: "ed-1", role: "EDITOR", mustChangePassword: false, active: true },
          session: { authMethod: "passkey" },
        });
        const res = await request(app.getHttpServer())[route.method](route.path).send({});
        expect(res.status).not.toBe(401);
        expect(res.status).not.toBe(403);
      });
    }
  });

  it("covers all six history admin routes", () => {
    expect(HISTORY_ADMIN_ROUTES).toHaveLength(6);
  });

  describe("history admin routes reject role NONE", () => {
    for (const route of HISTORY_ADMIN_ROUTES) {
      it(`${route.method.toUpperCase()} ${route.path} → 403 for role NONE`, async () => {
        getSession.mockResolvedValue({
          user: { id: "none-1", role: "NONE", mustChangePassword: false },
          session: { authMethod: "passkey" },
        });
        const res = await request(app.getHttpServer())[route.method](route.path);
        expect(res.status).toBe(403);
      });
    }
  });

  it("covers all seven nav admin routes", () => {
    expect(NAV_ADMIN_ROUTES).toHaveLength(7);
  });

  describe("nav admin routes reject EDITOR and role NONE", () => {
    for (const role of ["EDITOR", "NONE"]) {
      for (const route of NAV_ADMIN_ROUTES) {
        it(`${route.method.toUpperCase()} ${route.path} → 403 for ${role}`, async () => {
          getSession.mockResolvedValue({
            user: { id: `${role}-1`, role, mustChangePassword: false },
            session: { authMethod: "passkey" },
          });
          const res = await request(app.getHttpServer())[route.method](route.path);
          expect(res.status).toBe(403);
        });
      }
    }
  });

  describe("smart billing admin routes reject EDITOR and role NONE", () => {
    for (const role of ["EDITOR", "NONE"]) {
      for (const route of SMART_BILLING_ADMIN_ROUTES) {
        it(`${route.method.toUpperCase()} ${route.path} → 403 for ${role}`, async () => {
          getSession.mockResolvedValue({
            user: { id: `${role}-bill-1`, role, mustChangePassword: false, active: true },
            session: { authMethod: "passkey" },
          });
          const res = await request(app.getHttpServer())[route.method](route.path).send({});
          expect(res.status).toBe(403);
        });
      }
    }
  });

  it("GET /api/public/nav needs no session", async () => {
    getSession.mockResolvedValue(null);
    const res = await request(app.getHttpServer()).get("/api/public/nav");
    expect(res.status).toBe(200);
  });

  it("covers all six translation admin routes", () => {
    expect(TRANSLATION_ADMIN_ROUTES).toHaveLength(6);
  });

  describe("translation admin routes reject role NONE", () => {
    for (const route of TRANSLATION_ADMIN_ROUTES) {
      it(`${route.method.toUpperCase()} ${route.path} → 403 for role NONE`, async () => {
        getSession.mockResolvedValue({
          user: { id: "none-1", role: "NONE", mustChangePassword: false },
          session: { authMethod: "passkey" },
        });
        const res = await request(app.getHttpServer())[route.method](route.path);
        expect(res.status).toBe(403);
      });
    }
  });
});
