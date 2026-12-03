import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  ForbiddenException,
  NotFoundException,
  type ExecutionContext,
} from "@nestjs/common";
import { Reflector } from "@nestjs/core";
import { ModuleFlagGuard } from "./module-flag.guard";
import { ModulesService } from "./modules.service";

function fakeContext(url: string): ExecutionContext {
  return {
    getHandler: () => ({}),
    getClass: () => ({}),
    switchToHttp: () => ({
      getRequest: () => ({ url }),
    }),
  } as ExecutionContext;
}

describe("ModuleFlagGuard", () => {
  const modules = { isEnabled: vi.fn() };
  let guard: ModuleFlagGuard;

  beforeEach(() => {
    vi.clearAllMocks();
    const reflector = {
      getAllAndOverride: vi.fn().mockReturnValue("events"),
    } as unknown as Reflector;
    guard = new ModuleFlagGuard(reflector, modules as unknown as ModulesService);
  });

  it("passes when module is enabled", async () => {
    modules.isEnabled.mockResolvedValue(true);
    await expect(guard.canActivate(fakeContext("/api/public/events"))).resolves.toBe(true);
  });

  it("returns 404 on public routes when module is disabled", async () => {
    modules.isEnabled.mockResolvedValue(false);
    await expect(guard.canActivate(fakeContext("/api/public/events"))).rejects.toBeInstanceOf(
      NotFoundException,
    );
  });

  it("returns 403 on admin routes when module is disabled", async () => {
    modules.isEnabled.mockResolvedValue(false);
    await expect(
      guard.canActivate(fakeContext("/api/admin/events")),
    ).rejects.toBeInstanceOf(ForbiddenException);
  });

  it("passes when no module key is set", async () => {
    const reflector = {
      getAllAndOverride: vi.fn().mockReturnValue(undefined),
    } as unknown as Reflector;
    const openGuard = new ModuleFlagGuard(reflector, modules as unknown as ModulesService);
    await expect(openGuard.canActivate(fakeContext("/api/admin/home"))).resolves.toBe(true);
    expect(modules.isEnabled).not.toHaveBeenCalled();
  });
});
