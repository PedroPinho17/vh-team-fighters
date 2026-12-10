import { beforeEach, describe, expect, it, vi } from "vitest";

const { send, getSignedUrl, S3ClientMock } = vi.hoisted(() => {
  const send = vi.fn();
  const getSignedUrl = vi.fn();
  const S3ClientMock = vi.fn(function S3ClientMock(
    this: unknown,
    config?: unknown,
  ) {
    (S3ClientMock as unknown as { lastConfig?: unknown }).lastConfig = config;
    return { send };
  });
  return { send, getSignedUrl, S3ClientMock };
});

vi.mock("@aws-sdk/client-s3", () => ({
  S3Client: S3ClientMock,
  HeadBucketCommand: vi.fn(function HeadBucketCommand(input: unknown) {
    return { type: "HeadBucket", input };
  }),
  CreateBucketCommand: vi.fn(function CreateBucketCommand(input: unknown) {
    return { type: "CreateBucket", input };
  }),
  PutObjectCommand: vi.fn(function PutObjectCommand(input: unknown) {
    return { type: "PutObject", input };
  }),
  PutBucketCorsCommand: vi.fn(function PutBucketCorsCommand(input: unknown) {
    return { type: "PutBucketCors", input };
  }),
  PutBucketWebsiteCommand: vi.fn(function PutBucketWebsiteCommand(input: unknown) {
    return { type: "PutBucketWebsite", input };
  }),
  DeleteObjectCommand: vi.fn(function DeleteObjectCommand(input: unknown) {
    return { type: "DeleteObject", input };
  }),
}));

vi.mock("@aws-sdk/s3-request-presigner", () => ({
  getSignedUrl: (...args: unknown[]) => getSignedUrl(...args),
}));

vi.mock("crypto", async (importOriginal) => {
  const actual = await importOriginal<typeof import("crypto")>();
  return {
    ...actual,
    randomUUID: () => "00000000-0000-4000-8000-000000000001",
  };
});

import { MediaService } from "./media.service";
import { MEDIA_MAX_BYTES, isMediaKey } from "./media-folders";
import { CreateBucketCommand, HeadBucketCommand } from "@aws-sdk/client-s3";

describe("MediaService", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    delete process.env.S3_PUBLIC_URL;
    delete process.env.S3_PUBLIC_INCLUDE_BUCKET;
    process.env.S3_BUCKET = "vh-media";
    send.mockResolvedValue({});
  });

  it("configures S3Client with WHEN_REQUIRED checksum options", () => {
    new MediaService();
    expect(S3ClientMock).toHaveBeenCalledWith(
      expect.objectContaining({
        requestChecksumCalculation: "WHEN_REQUIRED",
        responseChecksumValidation: "WHEN_REQUIRED",
      }),
    );
  });

  it("createPresignedUpload returns key, uploadUrl and publicUrl without bucket path", async () => {
    getSignedUrl.mockResolvedValue("https://signed/upload");
    const service = new MediaService();
    const result = await service.createPresignedUpload("image/png", "gallery", 2048);
    expect(result.uploadUrl).toBe("https://signed/upload");
    expect(result.key).toMatch(/^gallery\/00000000-0000-4000-8000-000000000001\.png$/);
    expect(result.publicUrl).toBe(
      "http://vh-media.web.garage.localhost:3902/gallery/00000000-0000-4000-8000-000000000001.png",
    );
    expect(getSignedUrl).toHaveBeenCalledWith(
      expect.anything(),
      expect.anything(),
      expect.objectContaining({
        expiresIn: 600,
        signableHeaders: new Set(["content-type", "content-length"]),
      }),
    );
  });


  it("rejects non-image content types", async () => {
    const service = new MediaService();
    await expect(service.createPresignedUpload("text/html", "gallery", 2048)).rejects.toThrow(
      /contentType/i,
    );
  });

  it.each(["sponsors", "associacao", "modalities", "members", "avatars"])(
    "presigns the Phase 1B folder %j with a key the DTO validators accept",
    async (folder) => {
      getSignedUrl.mockResolvedValue("https://signed/upload");
      const service = new MediaService();
      const { key } = await service.createPresignedUpload("image/webp", folder, 2048);
      expect(key).toBe(`${folder}/00000000-0000-4000-8000-000000000001.webp`);
      expect(isMediaKey(key)).toBe(true);
    },
  );

  it("deleteObject removes avatars/ and members/ keys only", async () => {
    const service = new MediaService();
    await service.deleteObject("avatars/00000000-0000-4000-8000-000000000001.jpg");
    expect(send).toHaveBeenCalledWith(
      expect.objectContaining({
        type: "DeleteObject",
        input: expect.objectContaining({
          Key: "avatars/00000000-0000-4000-8000-000000000001.jpg",
        }),
      }),
    );
    await service.deleteObject("members/00000000-0000-4000-8000-000000000002.jpg");
    await expect(service.deleteObject("people/x.jpg")).rejects.toThrow(/avatars\/ ou members\//i);
    await expect(service.deleteObject("../avatars/x.jpg")).rejects.toThrow(/avatars\/ ou members\//i);
  });

  it.each(["image/svg+xml", "text/html", "application/xhtml+xml", "image/gif", "text/javascript"])(
    "rejects %s (only raster images: no stored XSS)",
    async (type) => {
      const service = new MediaService();
      await expect(service.createPresignedUpload(type, "gallery", 2048)).rejects.toThrow(
        /contentType/i,
      );
      expect(getSignedUrl).not.toHaveBeenCalled();
    },
  );

  it("accepts image/avif with an .avif key", async () => {
    getSignedUrl.mockResolvedValue("https://signed/upload");
    const service = new MediaService();
    const { key } = await service.createPresignedUpload("image/avif", "gallery", 2048);
    expect(key).toMatch(/.avif$/);
    expect(isMediaKey(key)).toBe(true);
  });

  it.each([undefined, 0, -1, 1.5, MEDIA_MAX_BYTES + 1])(
    "rejects contentLength %s (missing, empty or over the limit)",
    async (size) => {
      const service = new MediaService();
      await expect(
        service.createPresignedUpload("image/png", "gallery", size as number),
      ).rejects.toThrow(/10 MB/);
      expect(getSignedUrl).not.toHaveBeenCalled();
    },
  );

  it("signs the exact Content-Length into the upload URL", async () => {
    getSignedUrl.mockResolvedValue("https://signed/upload");
    const service = new MediaService();
    await service.createPresignedUpload("image/png", "gallery", MEDIA_MAX_BYTES);
    const command = getSignedUrl.mock.calls[0][1] as { input: Record<string, unknown> };
    expect(command.input).toMatchObject({ ContentType: "image/png", ContentLength: MEDIA_MAX_BYTES });
  });

  it("rejects path-traversal folders", async () => {
    const service = new MediaService();
    await expect(service.createPresignedUpload("image/png", "../x", 2048)).rejects.toThrow(
      /folder/i,
    );
  });

  it("getPublicUrl strips trailing slash; optional bucket segment", () => {
    process.env.S3_PUBLIC_URL = "https://cdn.example.com/";
    const service = new MediaService();
    expect(service.getPublicUrl("uploads/x.jpg")).toBe(
      "https://cdn.example.com/uploads/x.jpg",
    );

    process.env.S3_PUBLIC_INCLUDE_BUCKET = "true";
    const withBucket = new MediaService();
    expect(withBucket.getPublicUrl("uploads/x.jpg")).toBe(
      "https://cdn.example.com/vh-media/uploads/x.jpg",
    );
  });

  it("pingBucket returns true when HeadBucket succeeds", async () => {
    send.mockResolvedValue({});
    const service = new MediaService();
    await expect(service.pingBucket()).resolves.toBe(true);
  });

  it("pingBucket returns false when HeadBucket fails", async () => {
    send.mockRejectedValue(new Error("down"));
    const service = new MediaService();
    await expect(service.pingBucket()).resolves.toBe(false);
  });

  it("onModuleInit creates bucket when HeadBucket fails", async () => {
    send.mockRejectedValueOnce(new Error("404")).mockResolvedValue({});
    const service = new MediaService();
    await service.onModuleInit();
    expect(send).toHaveBeenCalled();
    expect(HeadBucketCommand).toHaveBeenCalled();
    expect(CreateBucketCommand).toHaveBeenCalled();
  });

  it("ensureEmailSafeImage leaves jpg/png keys unchanged", async () => {
    const service = new MediaService();
    await expect(service.ensureEmailSafeImage("gallery/hero.jpg")).resolves.toBe("gallery/hero.jpg");
  });

  it("tryDeleteAvatar skips empty keys and tolerates delete failures", async () => {
    const service = new MediaService();
    await service.tryDeleteAvatar(null);
    send.mockRejectedValue(new Error("fail"));
    await service.tryDeleteAvatar("avatars/old.png");
    expect(send).toHaveBeenCalled();
  });

  it("tryDeleteMemberPhoto ignores keys outside members/", async () => {
    const service = new MediaService();
    await service.tryDeleteMemberPhoto("avatars/old.png");
    expect(send).not.toHaveBeenCalled();
  });
});
