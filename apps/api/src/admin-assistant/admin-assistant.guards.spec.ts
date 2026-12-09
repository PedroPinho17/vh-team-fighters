import { describe, expect, it, vi } from "vitest";
import { ForbiddenException } from "@nestjs/common";
import { Reflector } from "@nestjs/core";
import { PermissionGuard } from "../auth/permission.guard";
import { ModuleFlagGuard } from "../modules/module-flag.guard";
import { REQUIRE_MODULE_KEY } from "../modules/module.decorator";
import { PERMISSION_KEY } from "../auth/require-permission.decorator";
import { UserRole } from "@vh/database";
import { AdminAssistantController } from "./admin-assistant.controller";

function fakeContext(user: { role: string } | null, url = "/api/admin/assistant/query") {
  return {
    getHandler: () => AdminAssistantController.prototype.query,
    getClass: () => AdminAssistantController,
    switchToHttp: () => ({
      getRequest: () => ({ user, url }),
    }),
  } as never;
}

describe("AdminAssistant guards", () => {
  it("PermissionGuard allows ADMIN and blocks EDITOR (clube.assistente)", () => {
    const reflector = new Reflector();
    const guard = new PermissionGuard(reflector);
    expect(guard.canActivate(fakeContext({ role: UserRole.ADMIN }))).toBe(true);
    expect(guard.canActivate(fakeContext({ role: UserRole.PRESIDENT }))).toBe(true);
    expect(() => guard.canActivate(fakeContext({ role: UserRole.EDITOR }))).toThrow(
      ForbiddenException,
    );
    expect(() => guard.canActivate(fakeContext({ role: UserRole.NONE }))).toThrow(
      ForbiddenException,
    );
  });

  it("ModuleFlagGuard blocks when admin_assistant is off", async () => {
    const reflector = {
      getAllAndOverride: vi.fn((key: string) =>
        key === REQUIRE_MODULE_KEY ? "admin_assistant" : undefined,
      ),
    };
    const modules = { isEnabled: vi.fn().mockResolvedValue(false) };
    const guard = new ModuleFlagGuard(reflector as never, modules as never);
    await expect(guard.canActivate(fakeContext({ role: UserRole.ADMIN }))).rejects.toBeInstanceOf(
      ForbiddenException,
    );
    expect(modules.isEnabled).toHaveBeenCalledWith("admin_assistant");
  });

  it("controller declares clube.assistente and admin_assistant module", () => {
    const permission = Reflect.getMetadata(PERMISSION_KEY, AdminAssistantController);
    const moduleKey = Reflect.getMetadata(REQUIRE_MODULE_KEY, AdminAssistantController);
    expect(permission).toBe("clube.assistente");
    expect(moduleKey).toBe("admin_assistant");
  });
});