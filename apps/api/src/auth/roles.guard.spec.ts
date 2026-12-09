import { describe, expect, it, vi } from "vitest";
import { ForbiddenException, type ExecutionContext } from "@nestjs/common";
import { Reflector } from "@nestjs/core";
import { UserRole } from "@vh/database";
import { RolesGuard } from "./roles.guard";
import { ROLES_KEY } from "./roles.decorator";

function fakeContext(user: { role?: string } | undefined): ExecutionContext {
  return {
    getHandler: () => ({}),
    getClass: () => ({}),
    switchToHttp: () => ({
      getRequest: () => ({ user }),
    }),
  } as ExecutionContext;
}

describe("RolesGuard (legacy)", () => {
  it("allows when no @Roles metadata is set", () => {
    const reflector = {
      getAllAndOverride: vi.fn().mockReturnValue(undefined),
    } as unknown as Reflector;
    const guard = new RolesGuard(reflector);
    expect(guard.canActivate(fakeContext({ role: UserRole.EDITOR }))).toBe(true);
  });

  it("denies missing role / NONE", () => {
    const reflector = {
      getAllAndOverride: vi.fn().mockReturnValue([UserRole.ADMIN]),
    } as unknown as Reflector;
    const guard = new RolesGuard(reflector);
    expect(() => guard.canActivate(fakeContext(undefined))).toThrow(ForbiddenException);
    expect(() => guard.canActivate(fakeContext({ role: UserRole.NONE }))).toThrow(
      ForbiddenException,
    );
  });

  it("allows SUPER_ADMIN for any @Roles list", () => {
    const reflector = {
      getAllAndOverride: vi.fn().mockReturnValue([UserRole.ADMIN]),
    } as unknown as Reflector;
    const guard = new RolesGuard(reflector);
    expect(guard.canActivate(fakeContext({ role: UserRole.SUPER_ADMIN }))).toBe(true);
    expect(reflector.getAllAndOverride).toHaveBeenCalledWith(ROLES_KEY, expect.any(Array));
  });

  it("allows ADMIN when listed and denies EDITOR on SUPER_ADMIN/ADMIN routes", () => {
    const reflector = {
      getAllAndOverride: vi
        .fn()
        .mockReturnValue([UserRole.SUPER_ADMIN, UserRole.ADMIN]),
    } as unknown as Reflector;
    const guard = new RolesGuard(reflector);
    expect(guard.canActivate(fakeContext({ role: UserRole.ADMIN }))).toBe(true);
    expect(() => guard.canActivate(fakeContext({ role: UserRole.EDITOR }))).toThrow(
      ForbiddenException,
    );
  });
});