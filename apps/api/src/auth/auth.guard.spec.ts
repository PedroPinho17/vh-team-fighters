import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  ExecutionContext,
  ForbiddenException,
  UnauthorizedException,
} from "@nestjs/common";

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

import { AdminGuard, AuthGuard } from "./auth.guard";

function fakeContext(req: Record<string, unknown>): ExecutionContext {
  return {
    switchToHttp: () => ({
      getRequest: () => req,
    }),
  } as ExecutionContext;
}

describe("AuthGuard", () => {
  const guard = new AuthGuard();

  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("throws UnauthorizedException when there is no session", async () => {
    getSession.mockResolvedValue(null);
    const req = { headers: {} };
    await expect(guard.canActivate(fakeContext(req))).rejects.toBeInstanceOf(
      UnauthorizedException,
    );
  });

  it("sets req.user and returns true when session exists", async () => {
    const user = { id: "u1", email: "a@example.com" };
    const session = { id: "s1" };
    getSession.mockResolvedValue({ user, session });
    const req: Record<string, unknown> = { headers: {} };
    await expect(guard.canActivate(fakeContext(req))).resolves.toBe(true);
    expect(req.user).toEqual(user);
    expect(req.session).toEqual(session);
  });

  it("throws ForbiddenException «Conta desactivada.» when the user is inactive", async () => {
    getSession.mockResolvedValue({
      user: { id: "u1", email: "a@example.com", active: false },
      session: {},
    });
    await expect(guard.canActivate(fakeContext({ headers: {} }))).rejects.toMatchObject({
      status: 403,
      message: "Conta desactivada.",
    });
  });

  it("treats a missing active flag as active", async () => {
    const user = { id: "u1", email: "a@example.com" };
    getSession.mockResolvedValue({ user, session: {} });
    await expect(guard.canActivate(fakeContext({ headers: {} }))).resolves.toBe(true);
  });
});

describe("AdminGuard", () => {
  const guard = new AdminGuard();

  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("throws UnauthorizedException when there is no session", async () => {
    getSession.mockResolvedValue(null);
    await expect(
      guard.canActivate(fakeContext({ headers: {} })),
    ).rejects.toBeInstanceOf(UnauthorizedException);
  });

  it("throws ForbiddenException «Conta desactivada.» when the user is inactive", async () => {
    getSession.mockResolvedValue({
      user: { id: "u1", role: "SUPER_ADMIN", mustChangePassword: false, active: false },
      session: {},
    });
    await expect(guard.canActivate(fakeContext({ headers: {} }))).rejects.toMatchObject({
      status: 403,
      message: "Conta desactivada.",
    });
  });

  it("treats a missing active flag as active", async () => {
    const user = { id: "u1", role: "ADMIN", mustChangePassword: false };
    getSession.mockResolvedValue({ user, session: {} });
    await expect(guard.canActivate(fakeContext({ headers: {} }))).resolves.toBe(true);
  });

  it("throws ForbiddenException when role is missing", async () => {
    getSession.mockResolvedValue({
      user: { id: "u1", role: undefined },
      session: {},
    });
    await expect(
      guard.canActivate(fakeContext({ headers: {} })),
    ).rejects.toBeInstanceOf(ForbiddenException);
  });

  it("throws ForbiddenException when role is NONE", async () => {
    getSession.mockResolvedValue({
      user: { id: "u1", role: "NONE" },
      session: {},
    });
    await expect(
      guard.canActivate(fakeContext({ headers: {} })),
    ).rejects.toBeInstanceOf(ForbiddenException);
  });

  it("throws MUST_CHANGE_PASSWORD when mustChangePassword is true", async () => {
    getSession.mockResolvedValue({
      user: { id: "u1", role: "ADMIN", mustChangePassword: true },
      session: {},
    });
    await expect(
      guard.canActivate(fakeContext({ headers: {} })),
    ).rejects.toMatchObject({
      response: expect.objectContaining({ code: "MUST_CHANGE_PASSWORD" }),
    });
  });

  it("allows ADMIN without mustChangePassword", async () => {
    const user = { id: "u1", role: "ADMIN", mustChangePassword: false };
    getSession.mockResolvedValue({ user, session: { id: "s1" } });
    const req: Record<string, unknown> = { headers: {} };
    await expect(guard.canActivate(fakeContext(req))).resolves.toBe(true);
    expect(req.user).toEqual(user);
  });

  it("allows EDITOR without mustChangePassword", async () => {
    const user = { id: "u1", role: "EDITOR", mustChangePassword: false };
    getSession.mockResolvedValue({ user, session: {} });
    const req: Record<string, unknown> = { headers: {} };
    await expect(guard.canActivate(fakeContext(req))).resolves.toBe(true);
    expect(req.user).toEqual(user);
  });

  it("allows SUPER_ADMIN without mustChangePassword", async () => {
    const user = { id: "u1", role: "SUPER_ADMIN", mustChangePassword: false };
    getSession.mockResolvedValue({ user, session: {} });
    const req: Record<string, unknown> = { headers: {} };
    await expect(guard.canActivate(fakeContext(req))).resolves.toBe(true);
    expect(req.user).toEqual(user);
  });
});

