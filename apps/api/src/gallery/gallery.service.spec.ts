import { beforeEach, describe, expect, it, vi } from "vitest";
import { NotFoundException } from "@nestjs/common";
import { GalleryService } from "./gallery.service";

function mockMaxQuery(max: string | number | null) {
  const getRawOne = vi.fn().mockResolvedValue({ max });
  const select = vi.fn().mockReturnValue({ getRawOne });
  return vi.fn().mockReturnValue({ select });
}

const ALBUM = {
  id: "al1",
  name: "Treinos",
  slug: "treinos",
  sortOrder: 2,
  createdAt: new Date("2026-01-01"),
  updatedAt: new Date("2026-01-01"),
};

describe("GalleryService", () => {
  const items = {
    find: vi.fn(),
    findAndCount: vi.fn(),
    findOne: vi.fn(),
    findOneBy: vi.fn(),
    save: vi.fn(),
    create: vi.fn((x) => x),
    remove: vi.fn(),
    createQueryBuilder: mockMaxQuery(null),
  };
  const redis = { getJson: vi.fn(), setJson: vi.fn(), del: vi.fn() };
  const translations = { deleteForEntity: vi.fn(), enqueueStaleDeeplRefresh: vi.fn() };
  const albums = { resolveForPhoto: vi.fn() };
  const media = { assertVideoObjectValid: vi.fn(), tryDeleteVideo: vi.fn() };
  let service: GalleryService;

  beforeEach(() => {
    vi.clearAllMocks();
    items.create.mockImplementation((x) => x);
    items.createQueryBuilder = mockMaxQuery(null);
    items.findOne.mockImplementation(async ({ where }: { where: { id: string } }) => ({
      id: where.id,
      imageKey: "k",
      albumId: null,
      album: null,
    }));
    albums.resolveForPhoto.mockResolvedValue(undefined);
    service = new GalleryService(
      items as never,
      redis as never,
      translations as never,
      albums as never,
      media as never,
    );
  });

  it("listPublic cache hit", async () => {
    const cached = [{ id: "g1" }];
    redis.getJson.mockResolvedValue(cached);
    await expect(service.listPublic()).resolves.toEqual(cached);
    expect(items.find).not.toHaveBeenCalled();
  });

  it("listPublic stays an array and each photo carries its album as { id, slug, name, sortOrder, coverItemId, category } or null", async () => {
    redis.getJson.mockResolvedValue(null);
    items.find.mockResolvedValue([
      { id: "g1", published: true, albumId: "al1", album: ALBUM },
      { id: "g2", published: true, albumId: null, album: null },
    ]);
    const result = await service.listPublic();
    const expected = [
      {
        id: "g1",
        published: true,
        albumId: "al1",
        album: { id: "al1", slug: "treinos", name: "Treinos", sortOrder: 2, coverItemId: null, category: null },
      },
      { id: "g2", published: true, albumId: null, album: null },
    ];
    expect(result).toEqual(expected);
    expect(items.find).toHaveBeenCalledWith({
      where: { published: true },
      relations: { album: true },
      order: { sortOrder: "ASC" },
    });
    expect(redis.setJson).toHaveBeenCalledWith("public:gallery", expected, 120);
  });

  it("listAdmin returns one page in display order with the album and the next order", async () => {
    items.findAndCount.mockResolvedValue([[{ id: "g1", album: ALBUM }], 60]);
    const list = await service.listAdmin("3", "20");
    expect(items.findAndCount).toHaveBeenCalledWith({
      relations: { album: true },
      order: { sortOrder: "ASC", id: "ASC" },
      skip: 40,
      take: 20,
    });
    expect(list).toMatchObject({ total: 60, page: 3, limit: 20, nextSortOrder: 1 });
    expect(list.items[0]!.album).toEqual({ id: "al1", slug: "treinos", name: "Treinos", sortOrder: 2, coverItemId: null, category: null });
  });

  it("getAdmin returns the item by id even when unpublished", async () => {
    items.findOne.mockResolvedValue({ id: "g1", published: false, album: null });
    await expect(service.getAdmin("g1")).resolves.toEqual({ id: "g1", published: false, album: null });
    expect(items.findOne).toHaveBeenCalledWith({ where: { id: "g1" }, relations: { album: true } });
  });

  it("getAdmin throws NotFoundException when missing", async () => {
    items.findOne.mockResolvedValue(null);
    await expect(service.getAdmin("x")).rejects.toBeInstanceOf(NotFoundException);
  });

  it("create defaults sortOrder to 1 and no album when the list is empty", async () => {
    items.save.mockImplementation(async (entity) => ({ id: "g1", ...entity }));
    const created = await service.create({ imageKey: "k" } as never);
    expect(created).toMatchObject({ id: "g1" });
    expect(items.create).toHaveBeenCalledWith({ imageKey: "k", albumId: null, sortOrder: 1 });
    expect(redis.del).toHaveBeenCalledWith("public:gallery");
  });

  it("create defaults sortOrder to max + 1", async () => {
    items.createQueryBuilder = mockMaxQuery("4");
    items.save.mockImplementation(async (entity) => ({ id: "g2", ...entity }));
    await service.create({ imageKey: "k2" } as never);
    expect(items.create).toHaveBeenCalledWith(expect.objectContaining({ sortOrder: 5 }));
  });

  it("create respects an explicit sortOrder", async () => {
    items.createQueryBuilder = mockMaxQuery("4");
    items.save.mockImplementation(async (entity) => ({ id: "g3", ...entity }));
    await service.create({ imageKey: "k3", sortOrder: 2 } as never);
    expect(items.create).toHaveBeenCalledWith(expect.objectContaining({ sortOrder: 2 }));
    expect(items.createQueryBuilder).not.toHaveBeenCalled();
  });

  it("create links the album found or created by name", async () => {
    albums.resolveForPhoto.mockResolvedValue("al1");
    items.save.mockImplementation(async (entity) => ({ id: "g4", ...entity }));
    await service.create({ imageKey: "k", albumName: "treinos" } as never);
    expect(albums.resolveForPhoto).toHaveBeenCalledWith({ albumId: undefined, albumName: "treinos" });
    expect(items.create).toHaveBeenCalledWith({ imageKey: "k", albumId: "al1", sortOrder: 1 });
    expect(items.create.mock.calls[0][0]).not.toHaveProperty("albumName");
  });

  it("update invalidates cache, keeps omitted fields and the current album", async () => {
    items.findOneBy.mockResolvedValue({ id: "g1", imageKey: "k", alt: "Treino", albumId: "al1" });
    items.save.mockImplementation(async (entity) => entity);
    await service.update("g1", { imageKey: "k2", alt: undefined } as never);
    expect(items.save).toHaveBeenCalledWith({ id: "g1", imageKey: "k2", alt: "Treino", albumId: "al1" });
    expect(redis.del).toHaveBeenCalledWith("public:gallery");
    expect(translations.enqueueStaleDeeplRefresh).toHaveBeenCalledWith("gallery_item", "g1");
  });

  it("update can move a photo out of its album", async () => {
    items.findOneBy.mockResolvedValue({ id: "g1", imageKey: "k", albumId: "al1" });
    items.save.mockImplementation(async (entity) => entity);
    albums.resolveForPhoto.mockResolvedValue(null);
    await service.update("g1", { imageKey: "k", albumId: null } as never);
    expect(items.save).toHaveBeenCalledWith({ id: "g1", imageKey: "k", albumId: null });
  });

  it("update throws NotFound for unknown id", async () => {
    items.findOneBy.mockResolvedValue(null);
    await expect(service.update("x", { imageKey: "k" } as never)).rejects.toBeInstanceOf(
      NotFoundException,
    );
  });

  it("remove invalidates cache", async () => {
    items.findOneBy.mockResolvedValue({ id: "g1" });
    items.remove.mockResolvedValue({});
    await service.remove("g1");
    expect(items.remove).toHaveBeenCalledWith({ id: "g1" });
    expect(redis.del).toHaveBeenCalledWith("public:gallery");
    expect(translations.deleteForEntity).toHaveBeenCalledWith("gallery_item", "g1");
  });

  it("create checks an uploaded video before saving; a refused file saves nothing", async () => {
    items.save.mockImplementation(async (entity) => ({ id: "g9", ...entity }));
    await service.create({ imageKey: "gallery/c.webp", videoKey: "gallery/v.mp4" } as never);
    expect(media.assertVideoObjectValid).toHaveBeenCalledWith("gallery/v.mp4");
    expect(items.create.mock.calls[0][0]).toMatchObject({ videoKey: "gallery/v.mp4" });

    vi.clearAllMocks();
    media.assertVideoObjectValid.mockRejectedValueOnce(new Error("O ficheiro não é um vídeo"));
    await expect(
      service.create({ imageKey: "gallery/c.webp", videoKey: "gallery/x.mp4" } as never),
    ).rejects.toThrow(/vídeo/);
    expect(items.save).not.toHaveBeenCalled();
  });

  it("create of a photo checks no video", async () => {
    items.save.mockImplementation(async (entity) => ({ id: "g9", ...entity }));
    await service.create({ imageKey: "gallery/c.webp" } as never);
    expect(media.assertVideoObjectValid).not.toHaveBeenCalled();
  });

  it("update replacing the video checks the new one and deletes the old file", async () => {
    items.findOneBy.mockResolvedValue({ id: "g1", imageKey: "k", videoKey: "gallery/old.mp4" });
    items.save.mockImplementation(async (entity) => entity);
    await service.update("g1", { imageKey: "k", videoKey: "gallery/new.webm" } as never);
    expect(media.assertVideoObjectValid).toHaveBeenCalledWith("gallery/new.webm");
    expect(media.tryDeleteVideo).toHaveBeenCalledWith("gallery/old.mp4");
  });

  it("update keeping the same video neither rechecks nor deletes it", async () => {
    items.findOneBy.mockResolvedValue({ id: "g1", imageKey: "k", videoKey: "gallery/v.mp4" });
    items.save.mockImplementation(async (entity) => entity);
    await service.update("g1", { imageKey: "k2", videoKey: "gallery/v.mp4" } as never);
    await service.update("g1", { imageKey: "k3" } as never);
    expect(media.assertVideoObjectValid).not.toHaveBeenCalled();
    expect(media.tryDeleteVideo).not.toHaveBeenCalled();
  });

  it("update turning a video into a photo deletes the video file", async () => {
    items.findOneBy.mockResolvedValue({ id: "g1", imageKey: "k", videoKey: "gallery/v.mp4" });
    items.save.mockImplementation(async (entity) => entity);
    await service.update("g1", { imageKey: "k", videoKey: null } as never);
    expect(items.save).toHaveBeenCalledWith(expect.objectContaining({ videoKey: null }));
    expect(media.assertVideoObjectValid).not.toHaveBeenCalled();
    expect(media.tryDeleteVideo).toHaveBeenCalledWith("gallery/v.mp4");
  });

  it("remove deletes the video file too", async () => {
    items.findOneBy.mockResolvedValue({ id: "g1", videoKey: "gallery/v.mp4" });
    items.remove.mockResolvedValue({});
    await service.remove("g1");
    expect(media.tryDeleteVideo).toHaveBeenCalledWith("gallery/v.mp4");
  });

  it("remove throws NotFound for unknown id", async () => {
    items.findOneBy.mockResolvedValue(null);
    await expect(service.remove("missing")).rejects.toBeInstanceOf(NotFoundException);
    expect(redis.del).not.toHaveBeenCalled();
    expect(translations.deleteForEntity).not.toHaveBeenCalled();
  });
});
