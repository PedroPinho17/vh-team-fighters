import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import {
  BadRequestException,
  ConflictException,
  INestApplication,
  ValidationPipe,
} from "@nestjs/common";
import { Reflector } from "@nestjs/core";
import { Test } from "@nestjs/testing";
import request from "supertest";
import { UserRole } from "@vh/database";
import { AdminGuard } from "../auth/auth.guard";
import { PermissionGuard } from "../auth/permission.guard";
import { MembersController } from "./members.controller";
import { MembersService } from "./members.service";
import { MemberGdprService } from "./member-gdpr.service";

const { getSession } = vi.hoisted(() => ({ getSession: vi.fn() }));

vi.mock("../auth/auth", () => ({ auth: { api: { getSession } } }));
vi.mock("better-auth/node", () => ({ fromNodeHeaders: (headers: unknown) => headers }));

function asRole(role: string | undefined) {
  getSession.mockResolvedValue({
    user: { id: `${role ?? "anon"}-1`, role, mustChangePassword: false, active: true },
    session: { authMethod: "passkey" },
  });
}

describe("DELETE /api/admin/members/:id/permanent", () => {
  let app: INestApplication;
  const members = {
    removePermanently: vi.fn(),
    list: vi.fn(),
    exportMembers: vi.fn(),
    pricing: vi.fn(),
    get: vi.fn(),
    history: vi.fn(),
    create: vi.fn(),
    patch: vi.fn(),
    remove: vi.fn(),
  };

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      controllers: [MembersController],
      providers: [
        Reflector,
        AdminGuard,
        PermissionGuard,
        { provide: MembersService, useValue: members },
        { provide: MemberGdprService, useValue: { export: vi.fn(), anonymise: vi.fn(), setPublicationConsent: vi.fn() } },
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
    members.removePermanently.mockResolvedValue({ ok: true, fullName: "Ana Teste" });
  });

  it("allows SUPER_ADMIN and forwards confirmName + actor", async () => {
    asRole(UserRole.SUPER_ADMIN);
    const res = await request(app.getHttpServer())
      .delete("/api/admin/members/m1/permanent")
      .send({ confirmName: "Ana Teste" });
    expect(res.status).toBe(200);
    expect(members.removePermanently).toHaveBeenCalledWith(
      "m1",
      expect.objectContaining({ confirmName: "Ana Teste" }),
      { id: "SUPER_ADMIN-1", role: UserRole.SUPER_ADMIN },
    );
  });

  it.each([UserRole.ADMIN, UserRole.PRESIDENT, UserRole.EDITOR, UserRole.NONE])("forbids %s", async (role) => {
    asRole(role);
    const res = await request(app.getHttpServer())
      .delete("/api/admin/members/m1/permanent")
      .send({ confirmName: "Ana Teste" });
    expect(res.status).toBe(403);
    expect(members.removePermanently).not.toHaveBeenCalled();
  });

  it("401 without session", async () => {
    getSession.mockResolvedValue(null);
    const res = await request(app.getHttpServer())
      .delete("/api/admin/members/m1/permanent")
      .send({ confirmName: "Ana Teste" });
    expect(res.status).toBe(401);
  });

  it("propagates 409 from the service (active athlete)", async () => {
    asRole(UserRole.SUPER_ADMIN);
    members.removePermanently.mockRejectedValueOnce(
      new ConflictException("Só é possível eliminar definitivamente atletas arquivados."),
    );
    const res = await request(app.getHttpServer())
      .delete("/api/admin/members/m1/permanent")
      .send({ confirmName: "Ana Teste" });
    expect(res.status).toBe(409);
    expect(res.body.message).toMatch(/arquivados/);
  });

  it("propagates 400 when the confirm name is wrong", async () => {
    asRole(UserRole.SUPER_ADMIN);
    members.removePermanently.mockRejectedValueOnce(
      new BadRequestException("O nome indicado não coincide com o do atleta."),
    );
    const res = await request(app.getHttpServer())
      .delete("/api/admin/members/m1/permanent")
      .send({ confirmName: "Outro" });
    expect(res.status).toBe(400);
    expect(res.body.message).toMatch(/não coincide/);
  });
});
