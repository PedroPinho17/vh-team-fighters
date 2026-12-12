import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { INestApplication } from "@nestjs/common";
import { Reflector } from "@nestjs/core";
import { Test } from "@nestjs/testing";
import request from "supertest";
import { AdminGuard } from "./auth.guard";
import { PermissionGuard } from "./permission.guard";
import { PlansController } from "../plans/plans.controller";
import { PlansService } from "../plans/plans.service";
import { PeopleController } from "../people/people.controller";
import { PeopleService } from "../people/people.service";
import { UsersController } from "../users/users.controller";
import { UsersService } from "../users/users.service";
import { ModuleFlagGuard } from "../modules/module-flag.guard";
import { ModulesService } from "../modules/modules.service";

const { getSession } = vi.hoisted(() => ({ getSession: vi.fn() }));

vi.mock("./auth", () => ({
  auth: { api: { getSession } },
}));
vi.mock("better-auth/node", () => ({
  fromNodeHeaders: (headers: unknown) => headers,
}));

function asRole(role: string | undefined) {
  getSession.mockResolvedValue({
    user: { id: `${role ?? "anon"}-1`, role, mustChangePassword: false, active: true },
    session: { authMethod: "passkey" },
  });
}

describe("permission matrix over HTTP", () => {
  let app: INestApplication;
  const plans = { listAdmin: vi.fn().mockResolvedValue([]) };
  const people = { listAdmin: vi.fn().mockResolvedValue([]) };
  const users = { list: vi.fn().mockResolvedValue({ items: [], total: 0, page: 1, limit: 10 }) };
  const modules = { isEnabled: vi.fn().mockResolvedValue(true) };

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      controllers: [PlansController, PeopleController, UsersController],
      providers: [
        Reflector,
        AdminGuard,
        PermissionGuard,
        ModuleFlagGuard,
        { provide: PlansService, useValue: plans },
        { provide: PeopleService, useValue: people },
        { provide: UsersService, useValue: users },
        { provide: ModulesService, useValue: modules },
      ],
    }).compile();

    app = moduleRef.createNestApplication();
    await app.init();
  });

  afterAll(async () => {
    await app.close();
  });

  beforeEach(() => {
    vi.clearAllMocks();
    modules.isEnabled.mockResolvedValue(true);
  });

  it.each([
    ["EDITOR", 403],
    ["ADMIN", 200],
    ["PRESIDENT", 200],
  ] as const)("GET /api/admin/plans as %s → %i", async (role, status) => {
    asRole(role);
    const res = await request(app.getHttpServer()).get("/api/admin/plans");
    expect(res.status).toBe(status);
    if (status === 200) expect(plans.listAdmin).toHaveBeenCalled();
    else expect(plans.listAdmin).not.toHaveBeenCalled();
  });

  it.each([
    ["EDITOR", 200],
    ["ADMIN", 200],
    ["NONE", 403],
  ] as const)("GET /api/admin/people as %s → %i", async (role, status) => {
    asRole(role);
    const res = await request(app.getHttpServer()).get("/api/admin/people");
    expect(res.status).toBe(status);
    if (status === 200) expect(people.listAdmin).toHaveBeenCalled();
  });

  it.each([
    ["EDITOR", 403],
    ["ADMIN", 200],
    ["PRESIDENT", 200],
    ["SUPER_ADMIN", 200],
  ] as const)("GET /api/admin/users as %s → %i", async (role, status) => {
    asRole(role);
    const res = await request(app.getHttpServer()).get("/api/admin/users");
    expect(res.status).toBe(status);
  });
});