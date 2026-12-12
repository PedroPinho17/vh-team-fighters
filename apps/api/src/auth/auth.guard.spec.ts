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

import { Reflector } from "@nestjs/core";
import {
  AdminGuard,
  AllowPendingSecondFactor,
  AuthGuard,
  TWO_FACTOR_REQUIRED_CODE,
  TWO_FACTOR_SETUP_MESSAGE,
  TWO_FACTOR_VERIFY_MESSAGE,
} from "./auth.guard";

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

  it("throws ForbiddenException «Conta desativada.» when the user is inactive", async () => {
    getSession.mockResolvedValue({
      user: { id: "u1", email: "a@example.com", active: false },
      session: {},
    });
    await expect(guard.canActivate(fakeContext({ headers: {} }))).rejects.toMatchObject({
      status: 403,
      message: "Conta desativada.",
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

  it("throws ForbiddenException «Conta desativada.» when the user is inactive", async () => {
    getSession.mockResolvedValue({
      user: { id: "u1", role: "SUPER_ADMIN", mustChangePassword: false, active: false },
      session: {},
    });
    await expect(guard.canActivate(fakeContext({ headers: {} }))).rejects.toMatchObject({
      status: 403,
      message: "Conta desativada.",
    });
  });

  it("treats a missing active flag as active", async () => {
    const user = { id: "u1", role: "ADMIN", mustChangePassword: false };
    getSession.mockResolvedValue({ user, session: { authMethod: "second-factor" } });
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
    getSession.mockResolvedValue({ user, session: { id: "s1", authMethod: "passkey" } });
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
    getSession.mockResolvedValue({ user, session: { authMethod: "second-factor" } });
    const req: Record<string, unknown> = { headers: {} };
    await expect(guard.canActivate(fakeContext(req))).resolves.toBe(true);
    expect(req.user).toEqual(user);
  });
});


describe("AdminGuard — second factor for management roles", () => {
  class Routes {
    normal() {}
    @AllowPendingSecondFactor()
    setup() {}
  }
  const guard = new AdminGuard(new Reflector());
  const ctx = (handler: keyof Routes, req: Record<string, unknown> = { headers: {} }) =>
    ({
      switchToHttp: () => ({ getRequest: () => req }),
      getHandler: () => Routes.prototype[handler],
      getClass: () => Routes,
    }) as unknown as ExecutionContext;

  async function forbidden(promise: Promise<unknown>) {
    const error = await promise.then(
      () => null,
      (e: unknown) => e,
    );
    expect(error).toBeInstanceOf(ForbiddenException);
    return (error as ForbiddenException).getResponse() as Record<string, unknown>;
  }

  beforeEach(() => vi.clearAllMocks());

  it.each(["SUPER_ADMIN", "ADMIN", "PRESIDENT"])("%s with a password-only session must set up the second factor", async (role) => {
    getSession.mockResolvedValue({ user: { id: "u1", role, twoFactorEnabled: false }, session: { authMethod: "password" } });
    expect(await forbidden(guard.canActivate(ctx("normal")))).toMatchObject({
      code: TWO_FACTOR_REQUIRED_CODE,
      reason: "setup",
      message: TWO_FACTOR_SETUP_MESSAGE,
    });
  });

  it("a TOTP account whose session skipped it (older session) must sign in again", async () => {
    getSession.mockResolvedValue({ user: { id: "u1", role: "ADMIN", twoFactorEnabled: true }, session: {} });
    expect(await forbidden(guard.canActivate(ctx("normal")))).toMatchObject({
      reason: "verify",
      message: TWO_FACTOR_VERIFY_MESSAGE,
    });
  });

  it("passes with a TOTP-verified or passkey session", async () => {
    for (const authMethod of ["second-factor", "passkey"]) {
      getSession.mockResolvedValue({ user: { id: "u1", role: "PRESIDENT" }, session: { authMethod } });
      await expect(guard.canActivate(ctx("normal")), authMethod).resolves.toBe(true);
    }
  });

  it("EDITOR is not required to use a second factor", async () => {
    getSession.mockResolvedValue({ user: { id: "u1", role: "EDITOR" }, session: { authMethod: "password" } });
    await expect(guard.canActivate(ctx("normal"))).resolves.toBe(true);
  });

  it("only routes marked for the setup are reachable while it is pending", async () => {
    getSession.mockResolvedValue({ user: { id: "u1", role: "ADMIN" }, session: { authMethod: "password" } });
    const req: Record<string, unknown> = { headers: {} };
    await expect(guard.canActivate(ctx("setup", req))).resolves.toBe(true);
    expect(req.user).toMatchObject({ id: "u1" });
  });

  it("without a Reflector it fails closed (no exception route)", async () => {
    getSession.mockResolvedValue({ user: { id: "u1", role: "ADMIN" }, session: { authMethod: "password" } });
    await expect(new AdminGuard().canActivate(ctx("setup"))).rejects.toBeInstanceOf(ForbiddenException);
  });

  it("mustChangePassword still wins over the second factor", async () => {
    getSession.mockResolvedValue({ user: { id: "u1", role: "ADMIN", mustChangePassword: true }, session: {} });
    expect(await forbidden(guard.canActivate(ctx("setup")))).toMatchObject({ code: "MUST_CHANGE_PASSWORD" });
  });
});
