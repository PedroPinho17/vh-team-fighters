import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { INestApplication } from "@nestjs/common";
import { Reflector } from "@nestjs/core";
import { Test } from "@nestjs/testing";
import { plainToInstance } from "class-transformer";
import { validate } from "class-validator";
import request from "supertest";
import { NotificationAudience, NotificationChannel, UserRole } from "@vh/database";
import { AdminGuard } from "../auth/auth.guard";
import { PermissionGuard } from "../auth/permission.guard";
import { NotificationsController } from "./notifications.controller";
import { CreateNotificationDto, NotificationPreviewDto, UpdateRecipientStatusDto } from "./notifications.dto";
import { NotificationsService } from "./notifications.service";

const { getSession } = vi.hoisted(() => ({ getSession: vi.fn() }));
vi.mock("../auth/auth", () => ({ auth: { api: { getSession } } }));
vi.mock("better-auth/node", () => ({ fromNodeHeaders: (h: unknown) => h }));

function asRole(role: string | null) {
  getSession.mockResolvedValue(
    role ? { user: { id: `${role}-1`, role, mustChangePassword: false }, session: { authMethod: "passkey" } } : null,
  );
}

const validCreate = {
  channel: NotificationChannel.WHATSAPP,
  audience: { type: NotificationAudience.UNPAID, period: "2026-12" },
  templateKey: "payment_reminder",
  body: "Olá {nome}",
};

describe("notifications HTTP (roles + DTO validation)", () => {
  let app: INestApplication;
  const service = {
    preview: vi.fn().mockResolvedValue({ counts: {} }),
    create: vi.fn().mockResolvedValue({ id: "n1" }),
    list: vi.fn().mockResolvedValue({ items: [] }),
    detail: vi.fn().mockResolvedValue({ id: "n1" }),
    updateRecipientStatus: vi.fn().mockResolvedValue({ id: "r1" }),
  };

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      controllers: [NotificationsController],
      providers: [Reflector, AdminGuard, PermissionGuard, { provide: NotificationsService, useValue: service }],
    }).compile();
    app = moduleRef.createNestApplication();
    await app.init();
  });

  afterAll(async () => {
    await app.close();
  });

  beforeEach(() => {
    vi.clearAllMocks();
    asRole(UserRole.ADMIN);
  });

  /** «Enviar notificação» from one row of «Pagamentos»: one athlete, payment reminder. */
  const singleAthlete = {
    channel: NotificationChannel.EMAIL_AND_WHATSAPP,
    audience: { type: NotificationAudience.MEMBERS, memberIds: ["m1"] },
    templateKey: "payment_reminder",
    subject: "Pagamento em falta",
    body: "Olá {nome}",
  };

  const ROUTES = [
    ["post", "/api/admin/notifications/preview", { channel: "EMAIL", audience: { type: "ACTIVE_ATHLETES" } }],
    ["post", "/api/admin/notifications", validCreate],
    ["post", "/api/admin/notifications", singleAthlete],
    ["get", "/api/admin/notifications", undefined],
    ["get", "/api/admin/notifications/n1", undefined],
    ["patch", "/api/admin/notifications/n1/recipients/r1", { status: "OPENED" }],
  ] as const;

  it.each(ROUTES)("ADMIN may %s %s", async (method, path, body) => {
    const res = await request(app.getHttpServer())[method](path).send(body ?? {});
    expect(res.status).toBeLessThan(300);
  });

  it.each(ROUTES)("SUPER_ADMIN may %s %s", async (method, path, body) => {
    asRole(UserRole.SUPER_ADMIN);
    const res = await request(app.getHttpServer())[method](path).send(body ?? {});
    expect(res.status).toBeLessThan(300);
  });

  it.each(ROUTES)("EDITOR gets 403 on %s %s (same as payments)", async (method, path, body) => {
    asRole(UserRole.EDITOR);
    const res = await request(app.getHttpServer())[method](path).send(body ?? {});
    expect(res.status).toBe(403);
  });

  it.each(ROUTES)("NONE gets 403 on %s %s", async (method, path, body) => {
    asRole(UserRole.NONE);
    const res = await request(app.getHttpServer())[method](path).send(body ?? {});
    expect(res.status).toBe(403);
  });

  it.each(ROUTES)("no session gets 401 on %s %s", async (method, path, body) => {
    asRole(null);
    const res = await request(app.getHttpServer())[method](path).send(body ?? {});
    expect(res.status).toBe(401);
    expect(service.create).not.toHaveBeenCalled();
  });

  it("passes the actor to create", async () => {
    await request(app.getHttpServer()).post("/api/admin/notifications").send(validCreate).expect(201);
    expect(service.create).toHaveBeenCalledWith(expect.objectContaining({ templateKey: "payment_reminder" }), {
      id: "ADMIN-1",
      role: UserRole.ADMIN,
    });
  });

  async function errorsOf<T extends object>(cls: new () => T, body: unknown) {
    return validate(plainToInstance(cls, body) as object, { whitelist: true, forbidNonWhitelisted: true });
  }

  it("a valid create body has no errors", async () => {
    expect(await errorsOf(CreateNotificationDto, validCreate)).toEqual([]);
    expect(await errorsOf(NotificationPreviewDto, { channel: "EMAIL", audience: { type: "ACTIVE_ATHLETES" } })).toEqual([]);
  });

  it.each([
    ["unknown channel", { ...validCreate, channel: "SMS" }],
    ["unknown template", { ...validCreate, templateKey: "spam" }],
    ["bad period", { ...validCreate, audience: { type: "UNPAID", period: "12/2026" } }],
    ["unknown audience", { ...validCreate, audience: { type: "EVERYONE" } }],
    ["body too long", { ...validCreate, body: "x".repeat(4001) }],
    ["subject too long", { ...validCreate, subject: "x".repeat(201) }],
    ["extra field", { ...validCreate, sendNow: true }],
    ["too many members", { ...validCreate, audience: { type: "MEMBERS", memberIds: Array.from({ length: 201 }, (_, i) => `m${i}`) } }],
  ])("create DTO rejects %s", async (_label, body) => {
    const errors = await errorsOf(CreateNotificationDto, body);
    expect(errors.length).toBeGreaterThan(0);
  });

  it("the recipient status DTO accepts only the WhatsApp queue states", async () => {
    for (const status of ["QUEUED", "OPENED", "MARKED_SENT"]) {
      expect(await errorsOf(UpdateRecipientStatusDto, { status })).toEqual([]);
    }
    for (const status of ["SENT", "FAILED", "SKIPPED", "nope"]) {
      expect((await errorsOf(UpdateRecipientStatusDto, { status })).length).toBe(1);
    }
  });
});
