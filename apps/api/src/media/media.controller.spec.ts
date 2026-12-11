import { beforeEach, describe, expect, it, vi } from "vitest";
import { GUARDS_METADATA } from "@nestjs/common/constants";
import { MediaController } from "./media.controller";
import { AdminGuard } from "../auth/auth.guard";

describe("MediaController", () => {
  const mediaService = {
    createPresignedUpload: vi.fn(),
  };
  let controller: MediaController;

  beforeEach(() => {
    vi.clearAllMocks();
    controller = new MediaController(mediaService as never);
  });

  it("presign delegates to media service", async () => {
    mediaService.createPresignedUpload.mockResolvedValue({ key: "k" });
    await controller.presign({ contentType: "image/png", folder: "gallery", contentLength: 2048 });
    expect(mediaService.createPresignedUpload).toHaveBeenCalledWith(
      "image/png",
      "gallery",
      2048,
      undefined,
    );
  });

  it("presign passes ownerId for person-scoped CV uploads", async () => {
    mediaService.createPresignedUpload.mockResolvedValue({ key: "cvs/p1_x.pdf" });
    await controller.presign({
      contentType: "application/pdf",
      folder: "cvs",
      contentLength: 1024,
      ownerId: "p1",
    });
    expect(mediaService.createPresignedUpload).toHaveBeenCalledWith(
      "application/pdf",
      "cvs",
      1024,
      "p1",
    );
  });

  it("is protected by AdminGuard at class level", () => {
    const guards = (Reflect.getMetadata(GUARDS_METADATA, MediaController) ??
      []) as unknown[];
    expect(guards).toContain(AdminGuard);
  });
});

