import { beforeAll, afterAll, beforeEach, describe, expect, it, vi } from "vitest";
import { INestApplication } from "@nestjs/common";
import { Reflector } from "@nestjs/core";
import { Test } from "@nestjs/testing";
import request from "supertest";
import { UserRole } from "@vh/database";
import { AdminGuard } from "../auth/auth.guard";
import { PermissionGuard } from "../auth/permission.guard";
import { GraduationsAdminController } from "./graduations.controller";
import { GraduationsService } from "./graduations.service";

const { getSession } = vi.hoisted(() => ({ getSession: vi.fn() }));

vi.mock("../auth/auth", () => ({ auth: { api: { getSession } } }));
vi.mock("better-auth/node", () => ({ fromNodeHeaders: (headers: unknown) => headers }));

describe("GraduationsAdminController UUID params", () => {
  const graduations = {
    updateRank: vi.fn(),
    deleteRank: vi.fn(),
    upsertMemberGraduation: vi.fn(),
    memberHistory: vi.fn(),
    getSession: vi.fn(),
    recordResults: vi.fn(),
    listRanks: vi.fn(),
    createRank: vi.fn(),
    applyPreset: vi.fn(),
    reorderRanks: vi.fn(),
    listMembers: vi.fn(),
    listSessions: vi.fn(),
    createSession: vi.fn(),
    updateSession: vi.fn(),
    deleteSession: vi.fn(),
    notifySession: vi.fn(),
  };
  let app: INestApplication;

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      controllers: [GraduationsAdminController],
      providers: [
        Reflector,
        AdminGuard,
        PermissionGuard,
        { provide: GraduationsService, useValue: graduations },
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
    getSession.mockResolvedValue({
      user: {
        id: "admin-1",
        role: UserRole.ADMIN,
        email: "a@b.pt",
        name: "A",
        mustChangePassword: false,
      },
      session: { authMethod: "passkey" },
    });
  });

  it("rejects non-UUID :id with 400; member ids are CUID2 so they are not UUID-validated", async () => {
    await request(app.getHttpServer()).delete("/api/admin/graduations/ranks/not-a-uuid").expect(400);
    await request(app.getHttpServer()).get("/api/admin/graduations/sessions/bad").expect(400);
    expect(graduations.deleteRank).not.toHaveBeenCalled();
    expect(graduations.getSession).not.toHaveBeenCalled();

    graduations.upsertMemberGraduation.mockResolvedValue({ ok: true });
    await request(app.getHttpServer())
      .put("/api/admin/graduations/members/clmember01abcdefghijklmnop")
      .send({ modalityId: "mod1", currentRankId: null })
      .expect(200);
    expect(graduations.upsertMemberGraduation).toHaveBeenCalledWith(
      "clmember01abcdefghijklmnop",
      expect.objectContaining({ modalityId: "mod1" }),
      expect.anything(),
    );
  });
});
