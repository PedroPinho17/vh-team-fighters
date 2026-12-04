import { beforeEach, describe, expect, it, vi } from "vitest";
import { GUARDS_METADATA } from "@nestjs/common/constants";
import { MediaController } from "./media.controller";
import { AdminGuard } from "../auth/auth.guard";

describe("MediaController", () => {
  const mediaService = {
    createPresignedUpload: vi.fn(),
  };
  const homeService = {
    invalidatePublicCache: vi.fn(),
  };
  let controller: MediaController;

  beforeEach(() => {
    vi.clearAllMocks();
    controller = new MediaController(mediaService as never, homeService as never);
  });

  it("presign delegates to media service", async () => {
    mediaService.createPresignedUpload.mockResolvedValue({ key: "k" });
    await controller.presign({ contentType: "image/png", folder: "gallery", contentLength: 2048 });
    expect(mediaService.createPresignedUpload).toHaveBeenCalledWith(
      "image/png",
      "gallery",
      2048,
    );
    expect(homeService.invalidatePublicCache).not.toHaveBeenCalled();
  });

  it("presign for branding folder invalidates public home cache", async () => {
    mediaService.createPresignedUpload.mockResolvedValue({ key: "branding/x.png" });
    await controller.presign({
      contentType: "image/png",
      folder: "branding",
      contentLength: 1024,
    });
    expect(homeService.invalidatePublicCache).toHaveBeenCalledTimes(1);
  });

  it("presign for home folder invalidates public home cache", async () => {
    mediaService.createPresignedUpload.mockResolvedValue({ key: "home/hero.jpg" });
    await controller.presign({
      contentType: "image/jpeg",
      folder: "home",
      contentLength: 4096,
    });
    expect(homeService.invalidatePublicCache).toHaveBeenCalledTimes(1);
  });

  it("is protected by AdminGuard at class level", () => {
    const guards = (Reflect.getMetadata(GUARDS_METADATA, MediaController) ??
      []) as unknown[];
    expect(guards).toContain(AdminGuard);
  });
});
