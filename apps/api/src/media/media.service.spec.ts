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
  HeadObjectCommand: vi.fn(function HeadObjectCommand(input: unknown) {
    return { type: "HeadObject", input };
  }),
  GetObjectCommand: vi.fn(function GetObjectCommand(input: unknown) {
    return { type: "GetObject", input };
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

import { MediaService, isAssistantDocKey } from "./media.service";
import {
  CV_CONTENT_TYPE,
  CV_MAGIC,
  CV_MAX_BYTES,
  MEDIA_MAX_BYTES,
  PERSON_CAREER_COACH_ONLY,
  isCvKey,
  isMediaKey,
  isVideoKey,
  sniffVideoType,
  VIDEO_MAX_BYTES,
} from "./media-folders";
import { CreateBucketCommand, HeadBucketCommand, PutObjectCommand } from "@aws-sdk/client-s3";

function coachPeopleRepo(id = "person1") {
  return {
    findOneBy: vi.fn().mockResolvedValue({ id, role: "COACH" }),
  };
}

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

  it("deleteObject removes avatars/, members/ and cvs/ keys only", async () => {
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
    await service.deleteObject("cvs/00000000-0000-4000-8000-000000000003.pdf");
    await expect(service.deleteObject("people/x.jpg")).rejects.toThrow(
      /avatars\/, members\/ ou cvs\//i,
    );
    await expect(service.deleteObject("../avatars/x.jpg")).rejects.toThrow(
      /avatars\/, members\/ ou cvs\//i,
    );
  });

  it("presigns application/pdf only for folder cvs with a person-scoped key", async () => {
    getSignedUrl.mockResolvedValue("https://signed/upload");
    const service = new MediaService(coachPeopleRepo() as never);
    const { key } = await service.createPresignedUpload(CV_CONTENT_TYPE, "cvs", 4096, "person1");
    expect(key).toBe("cvs/person1_00000000-0000-4000-8000-000000000001.pdf");
    expect(isCvKey(key)).toBe(true);
  });

  it("rejects cvs PDF presign without ownerId", async () => {
    const service = new MediaService(coachPeopleRepo() as never);
    await expect(service.createPresignedUpload(CV_CONTENT_TYPE, "cvs", 4096)).rejects.toThrow(
      /identificador da pessoa/i,
    );
    expect(getSignedUrl).not.toHaveBeenCalled();
  });

  it("rejects cvs PDF presign when the person is a FIGHTER", async () => {
    const people = {
      findOneBy: vi.fn().mockResolvedValue({ id: "person1", role: "FIGHTER" }),
    };
    const service = new MediaService(people as never);
    await expect(
      service.createPresignedUpload(CV_CONTENT_TYPE, "cvs", 4096, "person1"),
    ).rejects.toThrow(PERSON_CAREER_COACH_ONLY);
    expect(getSignedUrl).not.toHaveBeenCalled();
  });

  it("rejects application/pdf outside cvs", async () => {
    const service = new MediaService();
    await expect(
      service.createPresignedUpload(CV_CONTENT_TYPE, "gallery", 4096),
    ).rejects.toThrow(/pasta cvs/i);
    expect(getSignedUrl).not.toHaveBeenCalled();
  });

  it("rejects images in folder cvs", async () => {
    const service = new MediaService(coachPeopleRepo() as never);
    await expect(
      service.createPresignedUpload("image/png", "cvs", 4096, "person1"),
    ).rejects.toThrow(/só aceita ficheiros PDF/i);
    expect(getSignedUrl).not.toHaveBeenCalled();
  });

  it("assertCvObjectValid accepts a PDF with valid size and magic", async () => {
    send
      .mockResolvedValueOnce({ ContentLength: 128 })
      .mockResolvedValueOnce({
        Body: { transformToByteArray: async () => Uint8Array.from(CV_MAGIC) },
      });
    const service = new MediaService();
    await expect(
      service.assertCvObjectValid("cvs/00000000-0000-4000-8000-000000000001.pdf"),
    ).resolves.toEqual({
      key: "cvs/00000000-0000-4000-8000-000000000001.pdf",
      size: 128,
    });
  });

  it("assertCvObjectValid rejects bad magic and deletes the object", async () => {
    send
      .mockResolvedValueOnce({ ContentLength: 64 })
      .mockResolvedValueOnce({
        Body: { transformToByteArray: async () => Uint8Array.from([0, 1, 2, 3, 4]) },
      })
      .mockResolvedValueOnce({});
    const service = new MediaService();
    await expect(
      service.assertCvObjectValid("cvs/00000000-0000-4000-8000-000000000001.pdf"),
    ).rejects.toThrow(/PDF válido/i);
    expect(send).toHaveBeenCalledWith(
      expect.objectContaining({
        type: "DeleteObject",
        input: expect.objectContaining({
          Key: "cvs/00000000-0000-4000-8000-000000000001.pdf",
        }),
      }),
    );
  });

  it("assertCvObjectValid rejects oversized objects and deletes them", async () => {
    send.mockResolvedValueOnce({ ContentLength: CV_MAX_BYTES + 1 }).mockResolvedValueOnce({});
    const service = new MediaService();
    await expect(
      service.assertCvObjectValid("cvs/00000000-0000-4000-8000-000000000001.pdf"),
    ).rejects.toThrow(/10 MB/i);
    expect(send).toHaveBeenCalledWith(
      expect.objectContaining({
        type: "DeleteObject",
        input: expect.objectContaining({
          Key: "cvs/00000000-0000-4000-8000-000000000001.pdf",
        }),
      }),
    );
  });

  describe("gallery videos", () => {
    const MP4 = Uint8Array.from([0, 0, 0, 0x20, 0x66, 0x74, 0x79, 0x70, 0x69, 0x73, 0x6f, 0x6d]);
    const WEBM = Uint8Array.from([0x1a, 0x45, 0xdf, 0xa3, 0x9f, 0x42, 0x86, 0x81]);
    const KEY = "gallery/00000000-0000-4000-8000-000000000001.mp4";
    const body = (bytes: Uint8Array) => ({ Body: { transformToByteArray: async () => bytes } });

    it("presigns mp4 and webm in gallery/ up to 100 MB", async () => {
      getSignedUrl.mockResolvedValue("https://signed/upload");
      const service = new MediaService();
      const mp4 = await service.createPresignedUpload("video/mp4", "gallery", VIDEO_MAX_BYTES);
      expect(mp4.key).toBe(KEY);
      expect(isVideoKey(mp4.key)).toBe(true);
      const webm = await service.createPresignedUpload("video/webm", "gallery", 5_000_000);
      expect(webm.key).toMatch(/^gallery\/.+\.webm$/);
    });

    it("refuses videos outside the gallery and over 100 MB; images stay at 10 MB", async () => {
      const service = new MediaService();
      await expect(service.createPresignedUpload("video/mp4", "posts", 2048)).rejects.toThrow(/galeria/);
      await expect(service.createPresignedUpload("video/mp4", "cvs", 2048, "p1")).rejects.toThrow(/galeria/);
      await expect(
        service.createPresignedUpload("video/mp4", "gallery", VIDEO_MAX_BYTES + 1),
      ).rejects.toThrow(/100 MB/);
      await expect(
        service.createPresignedUpload("image/png", "gallery", MEDIA_MAX_BYTES + 1),
      ).rejects.toThrow(/10 MB/);
      expect(getSignedUrl).not.toHaveBeenCalled();
    });

    it("recognises mp4 (ftyp) and webm (EBML) by their first bytes", () => {
      expect(sniffVideoType(MP4)).toBe("video/mp4");
      expect(sniffVideoType(WEBM)).toBe("video/webm");
      expect(sniffVideoType(new TextEncoder().encode("<html><script>"))).toBeNull();
      expect(sniffVideoType(new Uint8Array())).toBeNull();
    });

    it("assertVideoObjectValid accepts a real mp4", async () => {
      send.mockResolvedValueOnce({ ContentLength: 5_000_000 }).mockResolvedValueOnce(body(MP4));
      await expect(new MediaService().assertVideoObjectValid(KEY)).resolves.toBeUndefined();
      expect(send).toHaveBeenCalledWith(
        expect.objectContaining({ type: "GetObject", input: expect.objectContaining({ Range: "bytes=0-15" }) }),
      );
    });

    it("assertVideoObjectValid deletes a disguised file (HTML, or webm named .mp4)", async () => {
      for (const bytes of [new TextEncoder().encode("<html>"), WEBM]) {
        send.mockReset();
        send.mockResolvedValueOnce({ ContentLength: 100 }).mockResolvedValueOnce(body(bytes)).mockResolvedValueOnce({});
        await expect(new MediaService().assertVideoObjectValid(KEY)).rejects.toThrow(/MP4 ou WebM/);
        expect(send).toHaveBeenCalledWith(
          expect.objectContaining({ type: "DeleteObject", input: expect.objectContaining({ Key: KEY }) }),
        );
      }
    });

    it("assertVideoObjectValid refuses missing, oversized and non-video keys", async () => {
      const service = new MediaService();
      await expect(service.assertVideoObjectValid("gallery/a.png")).rejects.toThrow(/vídeo inválida/);
      await expect(service.assertVideoObjectValid("posts/a.mp4")).rejects.toThrow(/vídeo inválida/);
      send.mockRejectedValueOnce(new Error("NotFound"));
      await expect(service.assertVideoObjectValid(KEY)).rejects.toThrow(/vídeo inválida/);
      send.mockResolvedValueOnce({ ContentLength: VIDEO_MAX_BYTES + 1 }).mockResolvedValueOnce({});
      await expect(service.assertVideoObjectValid(KEY)).rejects.toThrow(/100 MB/);
    });

    it("tryDeleteVideo only touches gallery videos and swallows failures", async () => {
      const service = new MediaService();
      await service.tryDeleteVideo(null);
      await service.tryDeleteVideo("gallery/photo.webp");
      expect(send).not.toHaveBeenCalled();
      send.mockRejectedValueOnce(new Error("down"));
      await expect(service.tryDeleteVideo(KEY)).resolves.toBeUndefined();
    });
  });

  it("tryDeleteCv ignores keys outside cvs/", async () => {
    const service = new MediaService();
    await service.tryDeleteCv("avatars/old.png");
    expect(send).not.toHaveBeenCalled();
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

  it("assertObjectExists resolves when HeadObject succeeds", async () => {
    send.mockResolvedValue({});
    const service = new MediaService();
    await expect(service.assertObjectExists("branding/logo.png")).resolves.toBeUndefined();
    expect(send).toHaveBeenCalledWith(
      expect.objectContaining({ type: "HeadObject", input: expect.objectContaining({ Key: "branding/logo.png" }) }),
    );
  });

  it("assertObjectExists throws BadRequest in pt-PT when the object is missing", async () => {
    send.mockRejectedValue(new Error("NotFound"));
    const service = new MediaService();
    await expect(service.assertObjectExists("branding/missing.png")).rejects.toMatchObject({
      status: 400,
      message: expect.stringMatching(/não existe|armazenamento/i),
    });
  });

  it("tryDeleteBrandingIfUnreferenced skips non-branding and still-referenced keys", async () => {
    const service = new MediaService();
    await service.tryDeleteBrandingIfUnreferenced("avatars/x.png", []);
    await service.tryDeleteBrandingIfUnreferenced("branding/logo.png", ["branding/logo.png"]);
    await service.tryDeleteBrandingIfUnreferenced(null, []);
    expect(send).not.toHaveBeenCalled();
  });

  it("tryDeleteBrandingIfUnreferenced deletes unreferenced branding keys via DeleteObject", async () => {
    send.mockResolvedValue({});
    const service = new MediaService();
    await service.tryDeleteBrandingIfUnreferenced("branding/old.png", [
      "branding/new.png",
      null,
      "branding/fav.png",
    ]);
    expect(send).toHaveBeenCalledWith(
      expect.objectContaining({
        type: "DeleteObject",
        input: expect.objectContaining({ Key: "branding/old.png" }),
      }),
    );
  });

  it("tryDeleteBrandingIfUnreferenced swallows DeleteObject failures", async () => {
    send.mockRejectedValue(new Error("fail"));
    const service = new MediaService();
    await expect(
      service.tryDeleteBrandingIfUnreferenced("branding/orphan.png", []),
    ).resolves.toBeUndefined();
  });
});

describe("MediaService assistant documents", () => {
  const KEY = "assistant-docs/00000000-0000-4000-8000-000000000001.pdf";

  beforeEach(() => {
    send.mockReset();
  });

  it("stores the PDF under a random assistant-docs key and never under a chosen name", async () => {
    send.mockResolvedValue({});
    const service = new MediaService();
    const key = await service.putAssistantDocument(Buffer.from("%PDF-1.4 x"));
    expect(key).toBe(KEY);
    expect(send).toHaveBeenCalledWith(
      expect.objectContaining({
        type: "PutObject",
        input: expect.objectContaining({ Key: KEY, ContentType: "application/pdf", ContentLength: 10 }),
      }),
    );
  });

  it("reads only assistant-docs keys and returns null on failures", async () => {
    const service = new MediaService();
    send.mockResolvedValueOnce({ Body: { transformToByteArray: async () => new Uint8Array([37, 80]) } });
    expect(await service.getAssistantDocument(KEY)).toEqual(Buffer.from([37, 80]));
    expect(await service.getAssistantDocument("cvs/x.pdf")).toBeNull();
    send.mockResolvedValueOnce({ Body: { transformToByteArray: async () => new Uint8Array([]) } });
    expect(await service.getAssistantDocument(KEY)).toBeNull();
    send.mockRejectedValueOnce(new Error("down"));
    expect(await service.getAssistantDocument(KEY)).toBeNull();
  });

  it("deletes only assistant-docs keys and swallows storage errors", async () => {
    const service = new MediaService();
    await service.tryDeleteAssistantDocument("avatars/x.png");
    await service.tryDeleteAssistantDocument(null);
    expect(send).not.toHaveBeenCalled();
    send.mockRejectedValueOnce(new Error("down"));
    await expect(service.tryDeleteAssistantDocument(KEY)).resolves.toBeUndefined();
    expect(send).toHaveBeenCalledWith(expect.objectContaining({ type: "DeleteObject" }));
  });

  it("recognises assistant document keys", () => {
    expect(isAssistantDocKey(KEY)).toBe(true);
    expect(isAssistantDocKey("assistant-docs/../cvs/a.pdf")).toBe(false);
    expect(isAssistantDocKey("assistant-docs/abc.pdf")).toBe(false);
  });
});

describe("MediaService private bucket", () => {
  const sent = () => send.mock.calls.map((c) => c[0] as { type: string; input: Record<string, unknown> });

  beforeEach(() => {
    send.mockReset();
    send.mockResolvedValue({});
    getSignedUrl.mockResolvedValue("https://signed/upload");
    process.env.S3_BUCKET = "vh-media";
    process.env.S3_PRIVATE_BUCKET = "vh-private";
    process.env.S3_CORS_ORIGINS = "https://vh.pt";
  });

  it("picks the bucket from the key's folder", () => {
    const service = new MediaService();
    expect(service.bucketFor("members/a.png")).toBe("vh-private");
    expect(service.bucketFor("cvs/p_x.pdf")).toBe("vh-private");
    expect(service.bucketFor("assistant-docs/x.pdf")).toBe("vh-private");
    expect(service.bucketFor("gallery/a.png")).toBe("vh-media");
    expect(service.bucketFor("avatars/a.png")).toBe("vh-media");
  });

  it("falls back to vh-private when S3_PRIVATE_BUCKET is not set", () => {
    delete process.env.S3_PRIVATE_BUCKET;
    expect(new MediaService().bucketFor("members/a.png")).toBe("vh-private");
  });

  it("presigns athlete photos into the private bucket, with no public URL", async () => {
    const service = new MediaService();
    const res = await service.createPresignedUpload("image/png", "members", 100);
    expect(res.publicUrl).toBeNull();
    expect(PutObjectCommand).toHaveBeenLastCalledWith(expect.objectContaining({ Bucket: "vh-private" }));
    const pub = await service.createPresignedUpload("image/png", "gallery", 100);
    expect(pub.publicUrl).toContain("gallery/");
    expect(PutObjectCommand).toHaveBeenLastCalledWith(expect.objectContaining({ Bucket: "vh-media" }));
  });

  it("presigns CVs into the private bucket and validates them there", async () => {
    const service = new MediaService(coachPeopleRepo() as never);
    const { key } = await service.createPresignedUpload(CV_CONTENT_TYPE, "cvs", 4096, "person1");
    expect(PutObjectCommand).toHaveBeenLastCalledWith(expect.objectContaining({ Bucket: "vh-private" }));
    send.mockReset();
    send
      .mockResolvedValueOnce({ ContentLength: 10 })
      .mockResolvedValueOnce({ Body: { transformToByteArray: async () => new Uint8Array(CV_MAGIC) } });
    await service.assertCvObjectValid(key);
    expect(sent().map((c) => c.input.Bucket)).toEqual(["vh-private", "vh-private"]);
  });

  it("stores and reads assistant documents in the private bucket", async () => {
    const service = new MediaService();
    await service.putAssistantDocument(Buffer.from("%PDF-1.4"));
    expect(sent()[0].input.Bucket).toBe("vh-private");
  });

  it("deletes athlete photos from the private bucket and avatars from the public one", async () => {
    const service = new MediaService();
    await service.deleteObject("members/a.png");
    await service.deleteObject("avatars/a.png");
    expect(sent().map((c) => c.input.Bucket)).toEqual(["vh-private", "vh-media"]);
  });

  it("getPrivateObject reads only private keys and returns the stored type", async () => {
    const service = new MediaService();
    send.mockResolvedValueOnce({
      ContentType: "image/png",
      Body: { transformToByteArray: async () => new Uint8Array([1, 2]) },
    });
    expect(await service.getPrivateObject("members/a.png")).toEqual({
      body: Buffer.from([1, 2]),
      contentType: "image/png",
    });
    expect(sent()[0].input).toEqual({ Bucket: "vh-private", Key: "members/a.png" });
    expect(await service.getPrivateObject("gallery/a.png")).toBeNull();
    expect(await service.getPrivateObject("members/../x")).toBeNull();
    send.mockRejectedValueOnce(new Error("NoSuchKey"));
    expect(await service.getPrivateObject("members/b.png")).toBeNull();
  });

  it("creates the private bucket with PUT-only CORS and no website", async () => {
    const service = new MediaService();
    await service.onModuleInit();
    const calls = sent();
    const privateCors = calls.find((c) => c.type === "PutBucketCors" && c.input.Bucket === "vh-private");
    expect(privateCors).toBeDefined();
    const rules = (privateCors!.input.CORSConfiguration as { CORSRules: Array<{ AllowedMethods: string[] }> })
      .CORSRules;
    expect(rules[0].AllowedMethods).toEqual(["PUT"]);
    expect(calls.some((c) => c.type === "PutBucketWebsite" && c.input.Bucket === "vh-private")).toBe(false);
    expect(calls.some((c) => c.type === "PutBucketWebsite" && c.input.Bucket === "vh-media")).toBe(true);
  });

  it("pingBucket checks both buckets", async () => {
    const service = new MediaService();
    expect(await service.pingBucket()).toBe(true);
    expect(sent().map((c) => c.input.Bucket)).toEqual(["vh-media", "vh-private"]);
    send.mockResolvedValueOnce({}).mockRejectedValueOnce(new Error("no private bucket"));
    expect(await service.pingBucket()).toBe(false);
  });

  it("never converts a private image for email", async () => {
    const service = new MediaService();
    await expect(service.ensureEmailSafeImage("members/a.webp")).rejects.toThrow("Chave de imagem inválida.");
  });
});
