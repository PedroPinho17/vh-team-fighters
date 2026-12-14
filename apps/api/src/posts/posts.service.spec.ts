import { beforeEach, describe, expect, it, vi } from "vitest";
import { ConflictException, NotFoundException } from "@nestjs/common";
import { QueryFailedError } from "typeorm";
import { PostsService } from "./posts.service";
import { fakeSlugRedirects } from "../testing/fake-slug-redirects";

function uniqueViolation() {
  return new QueryFailedError(
    'INSERT INTO "Post"',
    [],
    Object.assign(new Error('duplicate key value violates unique constraint "Post_slug_key"'), {
      code: "23505",
    }),
  );
}

describe("PostsService", () => {
  const posts = {
    find: vi.fn(),
    findAndCount: vi.fn(),
    findOneBy: vi.fn(),
    save: vi.fn(),
    create: vi.fn((x) => x),
    remove: vi.fn(),
  };
  const redis = { getJson: vi.fn(), setJson: vi.fn(), del: vi.fn() };
  const translations = { deleteForEntity: vi.fn(), enqueueStaleDeeplRefresh: vi.fn() };
  const publicPush = { announce: vi.fn() };
  let service: PostsService;
  let slugRedirects: ReturnType<typeof fakeSlugRedirects>;

  beforeEach(() => {
    vi.clearAllMocks();
    slugRedirects = fakeSlugRedirects();
    service = new PostsService(
      posts as never,
      redis as never,
      translations as never,
      slugRedirects as never,
      publicPush as never,
    );
  });

  it("a slug change keeps the old link: getBySlug(old) returns the post under its new slug", async () => {
    posts.findOneBy.mockResolvedValueOnce({ id: "p1", slug: "treino-aberto", published: true });
    posts.save.mockImplementation(async (x) => x);
    await service.update("p1", { title: "T", slug: "treino-aberto-sabado", body: "b", published: true } as never);
    expect(slugRedirects.rows).toEqual([expect.objectContaining({ oldSlug: "treino-aberto", postId: "p1" })]);

    posts.findOneBy.mockImplementation(async (where: { slug?: string; id?: string }) =>
      where.id === "p1" ? { id: "p1", slug: "treino-aberto-sabado", published: true } : null,
    );
    await expect(service.getBySlug("treino-aberto")).resolves.toMatchObject({ slug: "treino-aberto-sabado" });
    expect(posts.findOneBy).toHaveBeenLastCalledWith({ id: "p1", published: true });
  });

  it("listPublic returns cache hit without querying", async () => {
    redis.getJson.mockResolvedValue([{ id: "cached" }]);
    await expect(service.listPublic()).resolves.toEqual([{ id: "cached" }]);
    expect(posts.find).not.toHaveBeenCalled();
  });

  it("listPublic cache miss queries published posts and caches them", async () => {
    redis.getJson.mockResolvedValue(null);
    posts.find.mockResolvedValue([]);
    await expect(service.listPublic()).resolves.toEqual([]);
    expect(posts.find).toHaveBeenCalledWith({
      where: { published: true },
      order: { publishedAt: "DESC" },
    });
    expect(redis.setJson).toHaveBeenCalledWith("public:posts", [], 120);
  });

  it("getBySlug throws when missing", async () => {
    posts.findOneBy.mockResolvedValue(null);
    await expect(service.getBySlug("nope")).rejects.toBeInstanceOf(NotFoundException);
  });

  it("create sets publishedAt when published", async () => {
    posts.save.mockResolvedValue({ id: "p1" });
    await service.create({ title: "T", slug: "t", body: "b", published: true } as never);
    expect(posts.create).toHaveBeenCalledWith(
      expect.objectContaining({ publishedAt: expect.any(Date) }),
    );
  });

  it("announces published news to the public subscribers, never a draft", async () => {
    posts.save.mockResolvedValueOnce({ id: "p1", published: true });
    await service.create({ title: "T", slug: "t", body: "b", published: true } as never);
    expect(publicPush.announce).toHaveBeenCalledWith("news", "p1");

    publicPush.announce.mockClear();
    posts.save.mockResolvedValueOnce({ id: "p2", published: false });
    await service.create({ title: "R", slug: "r", body: "b", published: false } as never);
    expect(publicPush.announce).not.toHaveBeenCalled();
  });

  it("create invalidates cache", async () => {
    posts.save.mockResolvedValue({ id: "p1" });
    await service.create({ title: "T", slug: "t", body: "b", published: true } as never);
    expect(redis.del).toHaveBeenCalledWith("public:posts");
  });

  it("create maps duplicate slug (23505) to 409 Conflict", async () => {
    posts.save.mockRejectedValue(uniqueViolation());
    const error = await service
      .create({ title: "T", slug: "dup", body: "b", published: false } as never)
      .catch((e: unknown) => e);
    expect(error).toBeInstanceOf(ConflictException);
    expect((error as ConflictException).getStatus()).toBe(409);
    expect((error as ConflictException).message).toBe("Slug já existe.");
    expect(redis.del).not.toHaveBeenCalled();
  });

  it("update maps duplicate slug (23505) to 409 Conflict", async () => {
    posts.findOneBy.mockResolvedValue({ id: "p1", slug: "old" });
    posts.save.mockRejectedValue(uniqueViolation());
    await expect(
      service.update("p1", { title: "T", slug: "dup", body: "b" } as never),
    ).rejects.toBeInstanceOf(ConflictException);
  });

  it("rethrows non-unique database errors unchanged", async () => {
    const other = new QueryFailedError("INSERT", [], Object.assign(new Error("x"), { code: "23502" }));
    posts.save.mockRejectedValue(other);
    await expect(
      service.create({ title: "T", slug: "t", body: "b" } as never),
    ).rejects.toBe(other);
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

  it("update preserves fields omitted from the DTO in the returned entity", async () => {
    posts.findOneBy.mockResolvedValue({
      id: "p1",
      title: "Old",
      slug: "old",
      body: "b",
      excerpt: "Resumo",
      coverKey: "posts/cover.jpg",
      published: false,
      publishedAt: null,
    });
    posts.save.mockImplementation(async (entity) => entity);
    const result = await service.update("p1", {
      title: "New",
      slug: "old",
      body: "b",
      excerpt: undefined,
      coverKey: undefined,
    } as never);
    expect(result).toMatchObject({
      title: "New",
      excerpt: "Resumo",
      coverKey: "posts/cover.jpg",
    });
  });

  it("update throws NotFound for unknown id", async () => {
    posts.findOneBy.mockResolvedValue(null);
    await expect(
      service.update("missing", { title: "T", slug: "t", body: "b" } as never),
    ).rejects.toBeInstanceOf(NotFoundException);
    expect(posts.save).not.toHaveBeenCalled();
  });

  it("create and update queue a refresh of the stale DeepL translations", async () => {
    posts.save.mockResolvedValue({ id: "p1" });
    await service.create({ title: "T", slug: "t", body: "b" } as never);
    posts.findOneBy.mockResolvedValue({ id: "p1" });
    await service.update("p1", { title: "T2", slug: "t", body: "b" } as never);
    expect(translations.enqueueStaleDeeplRefresh).toHaveBeenCalledTimes(2);
    expect(translations.enqueueStaleDeeplRefresh).toHaveBeenCalledWith("post", "p1");
  });

  it("remove deletes the post, then its translations", async () => {
    posts.findOneBy.mockResolvedValue({ id: "p1" });
    posts.remove.mockResolvedValue({});
    await service.remove("p1");
    expect(translations.deleteForEntity).toHaveBeenCalledWith("post", "p1");
    expect(redis.del).toHaveBeenCalledWith("public:posts");
  });

  it("remove keeps the translations when the post cannot be deleted", async () => {
    posts.findOneBy.mockResolvedValue({ id: "p1" });
    posts.remove.mockRejectedValue(new Error("db down"));
    await expect(service.remove("p1")).rejects.toThrow("db down");
    expect(translations.deleteForEntity).not.toHaveBeenCalled();
  });

  it("getAdmin returns the post by id even when unpublished", async () => {
    const row = { id: "p1", published: false };
    posts.findOneBy.mockResolvedValue(row);
    await expect(service.getAdmin("p1")).resolves.toBe(row);
    expect(posts.findOneBy).toHaveBeenCalledWith({ id: "p1" });
  });

  it("getAdmin throws NotFoundException when missing", async () => {
    posts.findOneBy.mockResolvedValue(null);
    await expect(service.getAdmin("x")).rejects.toBeInstanceOf(NotFoundException);
  });

  it("listAdmin returns one page, last edited first, with the total", async () => {
    posts.findAndCount.mockResolvedValue([[{ id: "p1" }], 31]);
    await expect(service.listAdmin("2", "10")).resolves.toEqual({ items: [{ id: "p1" }], total: 31, page: 2, limit: 10 });
    expect(posts.findAndCount).toHaveBeenCalledWith({ order: { updatedAt: "DESC", id: "ASC" }, skip: 10, take: 10 });
    await service.listAdmin();
    expect(posts.findAndCount).toHaveBeenLastCalledWith({ order: { updatedAt: "DESC", id: "ASC" }, skip: 0, take: 25 });
  });
});
