import "reflect-metadata";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { GalleryAlbumsController } from "./gallery-albums.controller";

describe("GalleryAlbumsController", () => {
  const albums = { listAdmin: vi.fn(), create: vi.fn(), update: vi.fn(), remove: vi.fn(), photos: vi.fn() };
  let controller: GalleryAlbumsController;

  beforeEach(() => {
    vi.clearAllMocks();
    controller = new GalleryAlbumsController(albums as never);
  });

  it("delegates to the albums service", async () => {
    await controller.list();
    await controller.create({ name: "Treinos" });
    await controller.update("al1", { name: "Treinos 2026" });
    await controller.remove("al1");
    await controller.photos("al1");
    expect(albums.listAdmin).toHaveBeenCalled();
    expect(albums.create).toHaveBeenCalledWith({ name: "Treinos" });
    expect(albums.update).toHaveBeenCalledWith("al1", { name: "Treinos 2026" });
    expect(albums.remove).toHaveBeenCalledWith("al1");
    expect(albums.photos).toHaveBeenCalledWith("al1");
  });

  it("is admin only, behind the Galeria permission and module", () => {
    expect(Reflect.getMetadata("path", GalleryAlbumsController)).toBe("api/admin/gallery-albums");
    const guards = (Reflect.getMetadata("__guards__", GalleryAlbumsController) ?? []) as Array<{
      name: string;
    }>;
    expect(guards.map((g) => g.name)).toEqual(["AdminGuard", "PermissionGuard", "ModuleFlagGuard"]);
  });
});
