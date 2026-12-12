import { beforeEach, describe, expect, it, vi } from "vitest";
import { GUARDS_METADATA } from "@nestjs/common/constants";
import { ForbiddenException, NotFoundException } from "@nestjs/common";
import { MediaController, canUsePrivateFolder } from "./media.controller";
import { AdminGuard } from "../auth/auth.guard";

const user = (role: string) => ({ id: "u1", role }) as never;

function fakeRes() {
  const headers: Record<string, string> = {};
  return {
    headers,
    body: undefined as Buffer | undefined,
    setHeader(name: string, value: string) {
      headers[name.toLowerCase()] = value;
    },
    end(body: Buffer) {
      this.body = body;
    },
  };
}

describe("MediaController", () => {
  const mediaService = {
    createPresignedUpload: vi.fn(),
    getPrivateObject: vi.fn(),
  };
  let controller: MediaController;

  beforeEach(() => {
    vi.clearAllMocks();
    controller = new MediaController(mediaService as never);
  });

  it("presign delegates to media service", async () => {
    mediaService.createPresignedUpload.mockResolvedValue({ key: "k" });
    await controller.presign(
      { contentType: "image/png", folder: "gallery", contentLength: 2048 },
      user("EDITOR"),
    );
    expect(mediaService.createPresignedUpload).toHaveBeenCalledWith(
      "image/png",
      "gallery",
      2048,
      undefined,
    );
  });

  it("presign passes ownerId for person-scoped CV uploads", async () => {
    mediaService.createPresignedUpload.mockResolvedValue({ key: "cvs/p1_x.pdf" });
    await controller.presign(
      { contentType: "application/pdf", folder: "cvs", contentLength: 1024, ownerId: "p1" },
      user("ADMIN"),
    );
    expect(mediaService.createPresignedUpload).toHaveBeenCalledWith(
      "application/pdf",
      "cvs",
      1024,
      "p1",
    );
  });

  it("refuses uploads to athlete photos for roles that cannot see athletes", () => {
    expect(() =>
      controller.presign(
        { contentType: "image/png", folder: "members", contentLength: 10 },
        user("EDITOR"),
      ),
    ).toThrow(ForbiddenException);
    expect(mediaService.createPresignedUpload).not.toHaveBeenCalled();
  });

  it("maps private folders to the areas that show them", () => {
    expect(canUsePrivateFolder("ADMIN", "members")).toBe(true);
    expect(canUsePrivateFolder("PRESIDENT", "members")).toBe(true);
    expect(canUsePrivateFolder("EDITOR", "members")).toBe(false);
    expect(canUsePrivateFolder("EDITOR", "cvs")).toBe(true);
    expect(canUsePrivateFolder("NONE", "cvs")).toBe(false);
    // Assistant documents have their own route; never through this one.
    expect(canUsePrivateFolder("SUPER_ADMIN", "assistant-docs")).toBe(false);
    expect(canUsePrivateFolder("SUPER_ADMIN", "gallery")).toBe(false);
  });

  describe("private objects", () => {
    it("serves an athlete photo with private caching", async () => {
      mediaService.getPrivateObject.mockResolvedValue({
        body: Buffer.from("img"),
        contentType: "image/webp",
      });
      const res = fakeRes();
      await controller.privateObject("members", "a.webp", user("ADMIN"), res as never);
      expect(mediaService.getPrivateObject).toHaveBeenCalledWith("members/a.webp");
      expect(res.headers["content-type"]).toBe("image/webp");
      expect(res.headers["cache-control"]).toBe("private, max-age=300");
      expect(res.headers["x-content-type-options"]).toBe("nosniff");
      expect(res.body?.toString()).toBe("img");
    });

    it("refuses roles without the area and unknown folders", async () => {
      await expect(
        controller.privateObject("members", "a.webp", user("EDITOR"), fakeRes() as never),
      ).rejects.toBeInstanceOf(ForbiddenException);
      await expect(
        controller.privateObject("assistant-docs", "x.pdf", user("SUPER_ADMIN"), fakeRes() as never),
      ).rejects.toBeInstanceOf(NotFoundException);
      expect(mediaService.getPrivateObject).not.toHaveBeenCalled();
    });

    it("answers 404 for a missing object or an unexpected type", async () => {
      mediaService.getPrivateObject.mockResolvedValueOnce(null);
      await expect(
        controller.privateObject("cvs", "p_x.pdf", user("EDITOR"), fakeRes() as never),
      ).rejects.toBeInstanceOf(NotFoundException);
      mediaService.getPrivateObject.mockResolvedValueOnce({
        body: Buffer.from("<html>"),
        contentType: "text/html",
      });
      await expect(
        controller.privateObject("members", "a.png", user("ADMIN"), fakeRes() as never),
      ).rejects.toBeInstanceOf(NotFoundException);
    });

    it("serves a CV as an inline PDF", async () => {
      mediaService.getPrivateObject.mockResolvedValue({
        body: Buffer.from("%PDF-"),
        contentType: "application/pdf",
      });
      const res = fakeRes();
      await controller.privateObject("cvs", "p_x.pdf", user("EDITOR"), res as never);
      expect(res.headers["content-type"]).toBe("application/pdf");
      expect(res.headers["content-disposition"]).toBe("inline");
    });
  });

  it("is protected by AdminGuard at class level", () => {
    const guards = (Reflect.getMetadata(GUARDS_METADATA, MediaController) ??
      []) as unknown[];
    expect(guards).toContain(AdminGuard);
  });
});
