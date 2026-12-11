import { describe, expect, it, vi } from "vitest";
import { ForbiddenException } from "@nestjs/common";
import { Reflector } from "@nestjs/core";
import { PermissionGuard } from "../auth/permission.guard";
import { PERMISSION_KEY } from "../auth/require-permission.decorator";
import { REQUIRE_MODULE_KEY } from "../modules/module.decorator";
import { ACCESS_EDIT_FORBIDDEN, AssistantAccessController } from "./assistant-access.controller";

function build() {
  const modules = { listPublicEnabledMap: vi.fn().mockResolvedValue({ events: true }) };
  const allowlist = {
    rows: vi.fn().mockResolvedValue([]),
    save: vi.fn().mockResolvedValue([]),
  };
  const controller = new AssistantAccessController(modules as never, allowlist as never);
  return { controller, modules, allowlist };
}

function ctx(role: string | null) {
  return {
    getHandler: () => AssistantAccessController.prototype.map,
    getClass: () => AssistantAccessController,
    switchToHttp: () => ({ getRequest: () => ({ user: role ? { role } : null, url: "/api/admin/assistant/access" }) }),
  } as never;
}

describe("AssistantAccessController", () => {
  it("needs the «Assistente» area (EDITOR, NONE and members are refused) and works with the module off", () => {
    expect(Reflect.getMetadata(PERMISSION_KEY, AssistantAccessController)).toBe("clube.assistente");
    expect(Reflect.getMetadata(REQUIRE_MODULE_KEY, AssistantAccessController)).toBeUndefined();
    const guard = new PermissionGuard(new Reflector());
    expect(guard.canActivate(ctx("ADMIN"))).toBe(true);
    expect(guard.canActivate(ctx("SUPER_ADMIN"))).toBe(true);
    for (const role of ["EDITOR", "NONE", "MEMBER", null]) {
      expect(() => guard.canActivate(ctx(role))).toThrow(ForbiddenException);
    }
  });

  it("GET returns the map, read-only for ADMIN and editable for SUPER_ADMIN", async () => {
    const { controller, allowlist } = build();
    const asAdmin = await controller.map({ id: "a", role: "ADMIN" } as never);
    expect(asAdmin.editable).toBe(false);
    expect(allowlist.rows).toHaveBeenCalledWith("public");
    expect(allowlist.rows).toHaveBeenCalledWith("EDITOR");
    const asSuper = await controller.map({ id: "s", role: "SUPER_ADMIN" } as never);
    expect(asSuper.editable).toBe(true);
  });

  it.each(["ADMIN", "PRESIDENT", "EDITOR", "NONE"])("PUT is refused for %s", async (role) => {
    const { controller, allowlist } = build();
    await expect(
      controller.save("ADMIN", { views: [] }, { id: "x", role } as never),
    ).rejects.toThrow(ACCESS_EDIT_FORBIDDEN);
    expect(allowlist.save).not.toHaveBeenCalled();
  });

  it("PUT saves for SUPER_ADMIN, passing the confirmation only when it is exactly true", async () => {
    const { controller, allowlist } = build();
    const views = [{ name: "planos", enabled: true, columns: ["nome"] }];
    const result = await controller.save("ADMIN", { views }, { id: "s", role: "SUPER_ADMIN" } as never);
    expect(allowlist.save).toHaveBeenCalledWith("ADMIN", views, { id: "s", role: "SUPER_ADMIN" }, false);
    expect(result.editable).toBe(true);
    await controller.save("ADMIN", { views, confirmSensitive: true }, { id: "s", role: "SUPER_ADMIN" } as never);
    expect(allowlist.save).toHaveBeenLastCalledWith("ADMIN", views, { id: "s", role: "SUPER_ADMIN" }, true);
  });
});
