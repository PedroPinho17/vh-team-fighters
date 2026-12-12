import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { INestApplication } from "@nestjs/common";
import { Test } from "@nestjs/testing";
import request from "supertest";
import { AuthController } from "./auth.controller";
import { AuthGuard } from "./auth.guard";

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

describe("GET /api/me (AuthGuard)", () => {
  let app: INestApplication;

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      controllers: [AuthController],
      providers: [AuthGuard],
    }).compile();
    app = moduleRef.createNestApplication();
    await app.init();
  });

  afterAll(async () => {
    await app.close();
  });

  it("returns 403 «Conta desativada.» for a deactivated user", async () => {
    getSession.mockResolvedValue({
      user: { id: "u1", email: "a@x.pt", role: "ADMIN", active: false },
      session: { authMethod: "passkey" },
    });
    const res = await request(app.getHttpServer()).get("/api/me");
    expect(res.status).toBe(403);
    expect(res.body.message).toBe("Conta desativada.");
  });

  it("returns the user when active", async () => {
    const user = { id: "u1", email: "a@x.pt", role: "ADMIN", active: true };
    getSession.mockResolvedValue({ user, session: { authMethod: "passkey" } });
    const res = await request(app.getHttpServer()).get("/api/me");
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ user });
  });
});
