import { describe, expect, it, vi } from "vitest";
import { ForbiddenException, type ExecutionContext } from "@nestjs/common";
import { Reflector } from "@nestjs/core";
import { UserRole } from "@vh/database";
import { PermissionGuard } from "./permission.guard";
import { BACKOFFICE_ACCESS_KEY, PERMISSION_KEY } from "./require-permission.decorator";

function fakeContext(user: { role?: string } | undefined): ExecutionContext {
  return {
    getHandler: () => ({}),
    getClass: () => ({}),
    switchToHttp: () => ({
      getRequest: () => ({ user }),
    }),
  } as ExecutionContext;
}

function reflectorWith(permission?: string, backoffice?: boolean) {
  return {
    getAllAndOverride: vi.fn((key: string) => {
      if (key === PERMISSION_KEY) return permission;
      if (key === BACKOFFICE_ACCESS_KEY) return backoffice;
      return undefined;
    }),
  } as unknown as Reflector;
}

describe("PermissionGuard", () => {
  it("allows when no permission metadata is set", () => {
    const guard = new PermissionGuard(reflectorWith());
    expect(guard.canActivate(fakeContext({ role: UserRole.EDITOR }))).toBe(true);
  });

  it("denies NONE and missing role", () => {
    const guard = new PermissionGuard(reflectorWith("clube.atletas"));
    expect(() => guard.canActivate(fakeContext(undefined))).toThrow(ForbiddenException);
    expect(() => guard.canActivate(fakeContext({ role: UserRole.NONE }))).toThrow(ForbiddenException);
  });

  it("allows roles that have the area in the matrix", () => {
    const guard = new PermissionGuard(reflectorWith("site.horarios"));
    expect(guard.canActivate(fakeContext({ role: UserRole.EDITOR }))).toBe(true);
    expect(() => guard.canActivate(fakeContext({ role: UserRole.NONE }))).toThrow(ForbiddenException);
  });

  it("denies EDITOR on clube-only areas", () => {
    const guard = new PermissionGuard(reflectorWith("clube.pagamentos"));
    expect(() => guard.canActivate(fakeContext({ role: UserRole.EDITOR }))).toThrow(ForbiddenException);
    expect(guard.canActivate(fakeContext({ role: UserRole.ADMIN }))).toBe(true);
  });

  it("allows PRESIDENT on admin-like club areas", () => {
    const guard = new PermissionGuard(reflectorWith("clube.atletas"));
    expect(guard.canActivate(fakeContext({ role: UserRole.PRESIDENT }))).toBe(true);
  });

  it("allows any backoffice role with RequireBackoffice", () => {
    const guard = new PermissionGuard(reflectorWith(undefined, true));
    expect(guard.canActivate(fakeContext({ role: UserRole.PRESIDENT }))).toBe(true);
    expect(guard.canActivate(fakeContext({ role: UserRole.EDITOR }))).toBe(true);
  });

  it("SUPER_ADMIN passes only via matrix (all areas)", () => {
    const guard = new PermissionGuard(reflectorWith("sistema.modulos"));
    expect(guard.canActivate(fakeContext({ role: UserRole.SUPER_ADMIN }))).toBe(true);
    expect(() => guard.canActivate(fakeContext({ role: UserRole.ADMIN }))).toThrow(ForbiddenException);
  });
});