import "reflect-metadata";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { INestApplication, ValidationPipe } from "@nestjs/common";
import { Reflector } from "@nestjs/core";
import { Test } from "@nestjs/testing";
import request from "supertest";
import { ScheduleExceptionKind } from "@vh/database";
import { AdminGuard } from "../auth/auth.guard";
import { PermissionGuard } from "../auth/permission.guard";
import { AuditService } from "../billing/audit.service";
import { RedisService } from "../redis/redis.service";
import { ScheduleExceptionController } from "./schedule-exception.controller";
import {
  PublicScheduleExceptionsQueryDto,
  UpsertScheduleExceptionDto,
} from "./schedule-exception.dto";
import { ScheduleExceptionService } from "./schedule-exception.service";

const { getSession } = vi.hoisted(() => ({ getSession: vi.fn() }));

vi.mock("../auth/auth", () => ({ auth: { api: { getSession } } }));
vi.mock("better-auth/node", () => ({ fromNodeHeaders: (headers: unknown) => headers }));

describe("schedule exceptions over HTTP", () => {
  let app: INestApplication;
  const service = {
    listPublic: vi.fn(),
    listAdmin: vi.fn(),
    create: vi.fn(),
    update: vi.fn(),
    remove: vi.fn(),
  };

  beforeAll(async () => {
    const proto = ScheduleExceptionController.prototype;
    const declare = (method: string, ...types: unknown[]) =>
      Reflect.defineMetadata("design:paramtypes", types, proto, method);
    declare("listPublic", PublicScheduleExceptionsQueryDto);
    declare("create", UpsertScheduleExceptionDto, Object);
    declare("update", String, UpsertScheduleExceptionDto, Object);
    declare("remove", String, Object);

    const moduleRef = await Test.createTestingModule({
      controllers: [ScheduleExceptionController],
      providers: [
        Reflector,
        AdminGuard,
        PermissionGuard,
        { provide: ScheduleExceptionService, useValue: service },
        { provide: AuditService, useValue: { record: vi.fn() } },
        { provide: RedisService, useValue: { client: null } },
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
    service.listPublic.mockResolvedValue([]);
    service.listAdmin.mockResolvedValue([]);
    service.create.mockResolvedValue({ id: "e1" });
    service.update.mockResolvedValue({ id: "e1" });
    service.remove.mockResolvedValue({ ok: true });
  });

  it("GET public requires from and to", async () => {
    await request(app.getHttpServer()).get("/api/public/schedule-exceptions").expect(400);
    await request(app.getHttpServer())
      .get("/api/public/schedule-exceptions?from=2026-04-20&to=2026-05-20")
      .expect(200);
    expect(service.listPublic).toHaveBeenCalledWith("2026-04-20", "2026-05-20");
  });

  it("admin list requires auth", async () => {
    getSession.mockResolvedValue(null);
    await request(app.getHttpServer()).get("/api/admin/schedule-exceptions").expect(401);
  });

  it("admin list allows EDITOR (site.horarios) and rejects NONE", async () => {
    getSession.mockResolvedValue({
      user: { id: "ed-1", role: "EDITOR", mustChangePassword: false },
      session: { authMethod: "passkey" },
    });
    await request(app.getHttpServer()).get("/api/admin/schedule-exceptions").expect(200);

    getSession.mockResolvedValue({
      user: { id: "n-1", role: "NONE", mustChangePassword: false },
      session: { authMethod: "passkey" },
    });
    await request(app.getHttpServer()).get("/api/admin/schedule-exceptions").expect(403);
  });

  it("admin CRUD happy path", async () => {
    const body = {
      startDate: "2026-04-25",
      kind: ScheduleExceptionKind.CLOSED,
      title: "Feriado — 25 de Abril",
      published: true,
    };
    await request(app.getHttpServer()).get("/api/admin/schedule-exceptions").expect(200);
    await request(app.getHttpServer())
      .post("/api/admin/schedule-exceptions")
      .send(body)
      .expect(201);
    expect(service.create).toHaveBeenCalledWith(
      expect.objectContaining({ title: "Feriado — 25 de Abril" }),
      expect.objectContaining({ id: "sa-1" }),
    );
    await request(app.getHttpServer())
      .put("/api/admin/schedule-exceptions/e1")
      .send({ ...body, title: "Atualizado" })
      .expect(200);
    await request(app.getHttpServer())
      .delete("/api/admin/schedule-exceptions/e1")
      .expect(200);
    expect(service.remove).toHaveBeenCalledWith("e1", expect.objectContaining({ id: "sa-1" }));
  });

  it("POST rejects invalid kind and dates", async () => {
    await request(app.getHttpServer())
      .post("/api/admin/schedule-exceptions")
      .send({
        startDate: "25-04-2026",
        kind: "CLOSED",
        title: "X",
      })
      .expect(400);
    await request(app.getHttpServer())
      .post("/api/admin/schedule-exceptions")
      .send({
        startDate: "2026-04-25",
        kind: "HOLIDAY",
        title: "X",
      })
      .expect(400);
    await request(app.getHttpServer())
      .post("/api/admin/schedule-exceptions")
      .send({
        startDate: "2026-04-25",
        kind: ScheduleExceptionKind.CLOSED,
      })
      .expect(400);
  });
});
