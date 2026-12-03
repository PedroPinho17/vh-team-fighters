import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { INestApplication, ValidationPipe } from "@nestjs/common";
import { Reflector } from "@nestjs/core";
import { Test } from "@nestjs/testing";
import request from "supertest";
import { AdminGuard } from "./auth.guard";
import { RolesGuard } from "./roles.guard";
import { ModulesController } from "../modules/modules.controller";
import { ModulesService } from "../modules/modules.service";
import { EnrollmentsController } from "../enrollments/enrollments.controller";
import { EnrollmentsService } from "../enrollments/enrollments.service";
import { ModuleFlagGuard } from "../modules/module-flag.guard";

const { getSession } = vi.hoisted(() => ({
  getSession: vi.fn(),
}));

vi.mock("./auth", () => ({
  auth: {
    api: {
      getSession,
    },
  },
}));

vi.mock("better-auth/node", () => ({
  fromNodeHeaders: (headers: unknown) => headers,
}));

describe("EDITOR role HTTP boundaries", () => {
  let app: INestApplication;

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      controllers: [ModulesController, EnrollmentsController],
      providers: [
        Reflector,
        AdminGuard,
        RolesGuard,
        ModuleFlagGuard,
        {
          provide: ModulesService,
          useValue: {
            isEnabled: vi.fn().mockResolvedValue(true),
            listAdmin: vi.fn().mockResolvedValue([]),
            setEnabled: vi.fn(),
            listPublicEnabledMap: vi.fn().mockResolvedValue({}),
          },
        },
        {
          provide: EnrollmentsService,
          useValue: { listAdmin: vi.fn().mockResolvedValue([]) },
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

  it("EDITOR gets 403 on SUPER_ADMIN modules endpoint", async () => {
    getSession.mockResolvedValue({
      user: { id: "e1", role: "EDITOR", mustChangePassword: false },
      session: {},
    });
    const res = await request(app.getHttpServer()).get("/api/admin/modules");
    expect(res.status).toBe(403);
  });

  it("EDITOR gets 403 on ADMIN enrollments endpoint", async () => {
    getSession.mockResolvedValue({
      user: { id: "e1", role: "EDITOR", mustChangePassword: false },
      session: {},
    });
    const res = await request(app.getHttpServer()).get("/api/admin/enrollments");
    expect(res.status).toBe(403);
  });

  it("SUPER_ADMIN can list modules", async () => {
    getSession.mockResolvedValue({
      user: { id: "s1", role: "SUPER_ADMIN", mustChangePassword: false },
      session: {},
    });
    const res = await request(app.getHttpServer()).get("/api/admin/modules");
    expect(res.status).toBe(200);
  });
});
