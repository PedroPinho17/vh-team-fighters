import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { INestApplication, ValidationPipe } from "@nestjs/common";
import { Reflector } from "@nestjs/core";
import { Test } from "@nestjs/testing";
import request from "supertest";
import { AdminGuard } from "../auth/auth.guard";
import { PermissionGuard } from "../auth/permission.guard";
import { UsersController } from "./users.controller";
import { UsersService } from "./users.service";

const { getSession } = vi.hoisted(() => ({ getSession: vi.fn() }));

vi.mock("../auth/auth", () => ({ auth: { api: { getSession } } }));
vi.mock("better-auth/node", () => ({ fromNodeHeaders: (headers: unknown) => headers }));

function asRole(role: string | undefined, extra: Record<string, unknown> = {}) {
  getSession.mockResolvedValue({
    user: { id: `${role ?? "anon"}-1`, role, mustChangePassword: false, ...extra },
    session: { authMethod: "passkey" },
  });
}

const publicUser = { id: "u1", name: "Ana", email: "ana@clube.pt", role: "ADMIN", active: true };
const service = {
  list: vi.fn(),
  get: vi.fn(),
  create: vi.fn(),
  update: vi.fn(),
  remove: vi.fn(),
  resetPassword: vi.fn(),
};

const ROUTES: Array<{
  method: "get" | "post" | "patch" | "delete";
  path: string;
  body?: Record<string, unknown>;
  fn: keyof typeof service;
}> = [
  { method: "get", path: "/api/admin/users?q=ana&page=1&limit=10&role=ADMIN&active=true", fn: "list" },
  { method: "get", path: "/api/admin/users/u1", fn: "get" },
  {
    method: "post",
    path: "/api/admin/users",
    body: { name: "Rui", email: "rui@clube.pt", role: "EDITOR" },
    fn: "create",
  },
  { method: "patch", path: "/api/admin/users/u1", body: { role: "ADMIN" }, fn: "update" },
  { method: "delete", path: "/api/admin/users/u1", fn: "remove" },
  { method: "post", path: "/api/admin/users/u1/reset-password", fn: "resetPassword" },
];

describe("/api/admin/users over HTTP (sistema.utilizadores)", () => {
  let app: INestApplication;

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      controllers: [UsersController],
      providers: [Reflector, AdminGuard, PermissionGuard, { provide: UsersService, useValue: service }],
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
    service.list.mockResolvedValue({ items: [publicUser], total: 1, page: 1, limit: 10 });
    service.get.mockResolvedValue(publicUser);
    service.create.mockResolvedValue({ user: publicUser, temporaryPassword: "T", emailed: false });
    service.update.mockResolvedValue(publicUser);
    service.remove.mockResolvedValue({ deleted: true });
    service.resetPassword.mockResolvedValue({ user: publicUser, emailed: true });
  });

  for (const route of ROUTES) {
    const label = `${route.method.toUpperCase()} ${route.path.split("?")[0]}`;

    it.each(["SUPER_ADMIN", "ADMIN", "PRESIDENT"])(`${label} → 200/201 for %s`, async (role) => {
      asRole(role);
      const req = request(app.getHttpServer())[route.method](route.path);
      const res = await (route.body ? req.send(route.body) : req);
      expect([200, 201]).toContain(res.status);
      expect(service[route.fn]).toHaveBeenCalledTimes(1);
    });

    it.each(["EDITOR", "NONE"])(`${label} → 403 for %s`, async (role) => {
      asRole(role);
      const req = request(app.getHttpServer())[route.method](route.path);
      const res = await (route.body ? req.send(route.body) : req);
      expect(res.status).toBe(403);
      expect(service[route.fn]).not.toHaveBeenCalled();
    });

    it(`${label} → 401 without session`, async () => {
      getSession.mockResolvedValue(null);
      const res = await request(app.getHttpServer())[route.method](route.path);
      expect(res.status).toBe(401);
    });
  }

  it("a deactivated SUPER_ADMIN gets 403 «Conta desativada.»", async () => {
    asRole("SUPER_ADMIN", { active: false });
    const res = await request(app.getHttpServer()).get("/api/admin/users");
    expect(res.status).toBe(403);
    expect(res.body.message).toBe("Conta desativada.");
    expect(service.list).not.toHaveBeenCalled();
  });

  it("passes list filters to the service and the actor to writes", async () => {
    asRole("SUPER_ADMIN");
    await request(app.getHttpServer()).get("/api/admin/users?q=ana&page=2&limit=5&role=EDITOR&active=false");
    expect(service.list).toHaveBeenCalledWith({
      q: "ana",
      page: "2",
      limit: "5",
      role: "EDITOR",
      active: "false",
    });
    await request(app.getHttpServer()).delete("/api/admin/users/u1");
    expect(service.remove).toHaveBeenCalledWith("u1", { id: "SUPER_ADMIN-1", role: "SUPER_ADMIN" });
  });
});
