import { beforeEach, describe, expect, it, vi } from "vitest";
import { NotFoundException } from "@nestjs/common";
import { GalleryService } from "./gallery.service";

describe("GalleryService", () => {
  const items = {
    find: vi.fn(),
    findOneBy: vi.fn(),
    save: vi.fn(),
    create: vi.fn((x) => x),
    remove: vi.fn(),
  };
  const redis = { getJson: vi.fn(), setJson: vi.fn(), del: vi.fn() };
  const translations = { deleteForEntity: vi.fn(), enqueueStaleDeeplRefresh: vi.fn() };
  let service: GalleryService;

  beforeEach(() => {
    vi.clearAllMocks();
    service = new GalleryService(items as never, redis as never, translations as never);
  });

  it("listPublic cache hit", async () => {
    const cached = [{ id: "g1" }];
    redis.getJson.mockResolvedValue(cached);
    await expect(service.listPublic()).resolves.toEqual(cached);
    expect(items.find).not.toHaveBeenCalled();
  });

  it("listPublic cache miss returns published items and caches them", async () => {
    redis.getJson.mockResolvedValue(null);
    const rows = [{ id: "g1", published: true }];
    items.find.mockResolvedValue(rows);
    await expect(service.listPublic()).resolves.toEqual(rows);
    expect(items.find).toHaveBeenCalledWith({
      where: { published: true },
      order: { sortOrder: "ASC" },
    });
    expect(redis.setJson).toHaveBeenCalledWith("public:gallery", rows, 120);
  });

  it("listAdmin reads all items ordered", async () => {
    items.find.mockResolvedValue([]);
    await service.listAdmin();
    expect(items.find).toHaveBeenCalledWith({ order: { sortOrder: "ASC" } });
  });

  it("getAdmin returns the item by id even when unpublished", async () => {
    const row = { id: "g1", published: false };
    items.findOneBy.mockResolvedValue(row);
    await expect(service.getAdmin("g1")).resolves.toBe(row);
    expect(items.findOneBy).toHaveBeenCalledWith({ id: "g1" });
  });

  it("getAdmin throws NotFoundException when missing", async () => {
    items.findOneBy.mockResolvedValue(null);
    await expect(service.getAdmin("x")).rejects.toBeInstanceOf(NotFoundException);
  });

  it("create invalidates cache", async () => {
    items.save.mockResolvedValue({ id: "g1" });
    await service.create({ imageKey: "k" } as never);
    expect(redis.del).toHaveBeenCalledWith("public:gallery");
  });

  it("update invalidates cache and keeps omitted fields", async () => {
    items.findOneBy.mockResolvedValue({ id: "g1", imageKey: "k", alt: "Treino", album: "2026" });
    items.save.mockImplementation(async (entity) => entity);
    const result = await service.update("g1", {
      imageKey: "k2",
      alt: undefined,
      album: undefined,
    } as never);
    expect(result).toEqual({ id: "g1", imageKey: "k2", alt: "Treino", album: "2026" });
    expect(redis.del).toHaveBeenCalledWith("public:gallery");
  });

  it("remove invalidates cache", async () => {
    items.findOneBy.mockResolvedValue({ id: "g1" });
    items.remove.mockResolvedValue({});
    await service.remove("g1");
    expect(items.remove).toHaveBeenCalledWith({ id: "g1" });
    expect(redis.del).toHaveBeenCalledWith("public:gallery");
    expect(translations.deleteForEntity).toHaveBeenCalledWith("gallery_item", "g1");
  });

  it("remove throws NotFound for unknown id", async () => {
    items.findOneBy.mockResolvedValue(null);
    await expect(service.remove("missing")).rejects.toBeInstanceOf(NotFoundException);
    expect(redis.del).not.toHaveBeenCalled();
    expect(translations.deleteForEntity).not.toHaveBeenCalled();
  });
});
