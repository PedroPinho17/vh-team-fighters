import { beforeEach, describe, expect, it, vi } from "vitest";
import { NotFoundException } from "@nestjs/common";
import { PostsService } from "./posts.service";

describe("PostsService", () => {
  const posts = {
    find: vi.fn(),
    findOneBy: vi.fn(),
    save: vi.fn(),
    create: vi.fn((x) => x),
    remove: vi.fn(),
  };
  const redis = { getJson: vi.fn(), setJson: vi.fn(), del: vi.fn() };
  let service: PostsService;

  beforeEach(() => {
    vi.clearAllMocks();
    service = new PostsService(posts as never, redis as never);
  });

  it("listPublic caches", async () => {
    redis.getJson.mockResolvedValue(null);
    posts.find.mockResolvedValue([]);
    await service.listPublic();
    expect(redis.setJson).toHaveBeenCalled();
  });

  it("getBySlug throws when missing", async () => {
    posts.findOneBy.mockResolvedValue(null);
    await expect(service.getBySlug("x")).rejects.toBeInstanceOf(NotFoundException);
  });

  it("create sets publishedAt when published", async () => {
    posts.save.mockResolvedValue({ id: "p1" });
    await service.create({ title: "T", slug: "t", body: "b", published: true } as never);
    expect(posts.create).toHaveBeenCalledWith(
      expect.objectContaining({ publishedAt: expect.any(Date) }),
    );
  });

  it("update invalidates cache", async () => {
    posts.findOneBy.mockResolvedValue({ id: "p1" });
    posts.save.mockResolvedValue({ id: "p1" });
    await service.update("p1", {
      title: "T",
      slug: "t",
      body: "b",
      published: false,
    } as never);
    expect(redis.del).toHaveBeenCalledWith("public:posts");
  });

  it("listAdmin reads repository", async () => {
    posts.find.mockResolvedValue([]);
    await service.listAdmin();
    expect(posts.find).toHaveBeenCalled();
  });
});
