import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { INestApplication, ValidationPipe } from "@nestjs/common";
import { Reflector } from "@nestjs/core";
import { Test } from "@nestjs/testing";
import request from "supertest";
import { AdminGuard } from "../auth/auth.guard";
import { PermissionGuard } from "../auth/permission.guard";
import { ModuleFlagGuard } from "../modules/module-flag.guard";
import { ModulesService } from "../modules/modules.service";
import { HistoryController } from "./history.controller";
import { HistoryService } from "./history.service";

const { getSession } = vi.hoisted(() => ({ getSession: vi.fn() }));

vi.mock("../auth/auth", () => ({
  auth: { api: { getSession } },
}));

vi.mock("better-auth/node", () => ({
  fromNodeHeaders: (headers: unknown) => headers,
}));

describe("history module flag over HTTP", () => {
  let app: INestApplication;
  const modules = { isEnabled: vi.fn() };
  const history = {
    getPublic: vi.fn(),
    getAdmin: vi.fn(),
  };

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      controllers: [HistoryController],
      providers: [
        Reflector,
        AdminGuard,
        PermissionGuard,
        ModuleFlagGuard,
        { provide: ModulesService, useValue: modules },
        { provide: HistoryService, useValue: history },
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
    modules.isEnabled.mockResolvedValue(true);
    history.getPublic.mockResolvedValue({ foundedYear: 2010, milestones: [] });
    history.getAdmin.mockResolvedValue({ milestones: [] });
    getSession.mockResolvedValue({
      user: { id: "admin-1", role: "ADMIN", mustChangePassword: false },
      session: { authMethod: "passkey" },
    });
  });

  it("GET /api/public/history is public and returns 200 when the module is on", async () => {
    getSession.mockResolvedValue(null);
    const res = await request(app.getHttpServer()).get("/api/public/history");
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ foundedYear: 2010, milestones: [] });
    expect(modules.isEnabled).toHaveBeenCalledWith("history");
  });

  it("GET /api/public/history returns 404 when the history module is disabled", async () => {
    getSession.mockResolvedValue(null);
    modules.isEnabled.mockImplementation(async (key: string) => key !== "history");
    const res = await request(app.getHttpServer()).get("/api/public/history");
    expect(res.status).toBe(404);
    expect(history.getPublic).not.toHaveBeenCalled();
  });

  it("GET /api/admin/history returns 403 (not 404) when the module is disabled", async () => {
    modules.isEnabled.mockResolvedValue(false);
    const res = await request(app.getHttpServer()).get("/api/admin/history");
    expect(res.status).toBe(403);
    expect(history.getAdmin).not.toHaveBeenCalled();
  });

  it.each(["EDITOR", "ADMIN", "SUPER_ADMIN"])("GET /api/admin/history returns 200 for %s", async (role) => {
    getSession.mockResolvedValue({
      user: { id: `${role}-1`, role, mustChangePassword: false },
      session: { authMethod: "passkey" },
    });
    const res = await request(app.getHttpServer()).get("/api/admin/history");
    expect(res.status).toBe(200);
    expect(history.getAdmin).toHaveBeenCalledTimes(1);
  });

  it("GET /api/admin/history returns 403 for role NONE without reaching the service", async () => {
    getSession.mockResolvedValue({
      user: { id: "none-1", role: "NONE", mustChangePassword: false },
      session: { authMethod: "passkey" },
    });
    const res = await request(app.getHttpServer()).get("/api/admin/history");
    expect(res.status).toBe(403);
    expect(history.getAdmin).not.toHaveBeenCalled();
  });
});
