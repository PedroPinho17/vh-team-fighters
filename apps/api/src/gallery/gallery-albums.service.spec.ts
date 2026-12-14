import { beforeEach, describe, expect, it, vi } from "vitest";
import { BadRequestException, ConflictException, NotFoundException } from "@nestjs/common";
import {
  GALLERY_ALBUM_COVER_INVALID,
  GALLERY_ALBUM_NAME_TAKEN,
  GALLERY_ALBUM_NOT_FOUND,
  GalleryAlbumsService,
  albumRef,
} from "./gallery-albums.service";

function mockMaxQuery(max: string | number | null) {
  const getRawOne = vi.fn().mockResolvedValue({ max });
  const select = vi.fn().mockReturnValue({ getRawOne });
  return vi.fn().mockReturnValue({ select });
}

type Album = { id: string; name: string; slug: string; sortOrder: number };

describe("GalleryAlbumsService", () => {
  let stored: Album[];
  const albums = {
    find: vi.fn(),
    findOneBy: vi.fn(),
    existsBy: vi.fn(),
    save: vi.fn(),
    create: vi.fn((x) => x),
    remove: vi.fn(),
    createQueryBuilder: mockMaxQuery(null),
  };
  const items = { find: vi.fn(), update: vi.fn(), findOne: vi.fn() };
  const redis = { del: vi.fn() };
  const translations = { deleteForEntity: vi.fn(), enqueueStaleDeeplRefresh: vi.fn() };
  let service: GalleryAlbumsService;

  beforeEach(() => {
    vi.clearAllMocks();
    stored = [
      { id: "al1", name: "Treinos", slug: "treinos", sortOrder: 1 },
      { id: "al2", name: "Torneios", slug: "torneios", sortOrder: 2 },
    ];
    albums.find.mockImplementation(async () => stored);
    albums.findOneBy.mockImplementation(async ({ id }: { id: string }) =>
      stored.find((a) => a.id === id) ?? null,
    );
    albums.save.mockImplementation(async (entity: Partial<Album>) => ({ id: "new", ...entity }));
    albums.create.mockImplementation((x) => x);
    albums.createQueryBuilder = mockMaxQuery(2);
    service = new GalleryAlbumsService(
      albums as never,
      items as never,
      redis as never,
      translations as never,
    );
  });

  it("albumRef keeps only id, slug, name, order, the chosen cover and the category", () => {
    expect(albumRef({ ...stored[0], createdAt: new Date() } as never)).toEqual({ ...stored[0], coverItemId: null, category: null });
    expect(albumRef({ ...stored[0], category: "TRAINING" } as never)?.category).toBe("TRAINING");
    expect(albumRef({ ...stored[0], coverItemId: "g7" } as never)?.coverItemId).toBe("g7");
    expect(albumRef(null)).toBeNull();
    expect(albumRef(undefined)).toBeNull();
  });

  it("lists albums in order with their photo count", async () => {
    items.find.mockResolvedValue([
      { id: "g1", albumId: "al1" },
      { id: "g2", albumId: "al1" },
      { id: "g3", albumId: null },
    ]);
    const list = await service.listAdmin();
    expect(albums.find).toHaveBeenCalledWith({ order: { sortOrder: "ASC", name: "ASC" } });
    expect(items.find).toHaveBeenCalledWith({
      select: { id: true, albumId: true, imageKey: true, published: true },
      order: { sortOrder: "ASC", id: "ASC" },
    });
    expect(list.map((a) => [a.id, a.photoCount])).toEqual([
      ["al1", 2],
      ["al2", 0],
    ]);
  });

  it("gives each album the cover the site shows", async () => {
    const photos = [
      { id: "g0", albumId: "al1", imageKey: "gallery/0.jpg", published: false },
      { id: "g1", albumId: "al1", imageKey: "gallery/1.jpg", published: true },
      { id: "g2", albumId: "al1", imageKey: "gallery/2.jpg", published: true },
      { id: "g3", albumId: "al2", imageKey: "gallery/3.jpg", published: true },
      { id: "g4", albumId: "al2", imageKey: "gallery/4.jpg", published: false },
    ];
    const coverOf = async (al1: string | null, al2: string | null) => {
      stored[0] = { ...stored[0], coverItemId: al1 } as Album;
      stored[1] = { ...stored[1], coverItemId: al2 } as Album;
      items.find.mockResolvedValueOnce(photos);
      return (await service.listAdmin()).map((a) => a.coverKey);
    };
    // Automatic: first published photo (the unpublished g0 is skipped).
    expect(await coverOf(null, null)).toEqual(["gallery/1.jpg", "gallery/3.jpg"]);
    // Chosen photo of the album.
    expect(await coverOf("g2", null)).toEqual(["gallery/2.jpg", "gallery/3.jpg"]);
    // Unpublished, from another album or deleted: back to the first published one.
    expect(await coverOf("g0", "g4")).toEqual(["gallery/1.jpg", "gallery/3.jpg"]);
    expect(await coverOf("g3", "gone")).toEqual(["gallery/1.jpg", "gallery/3.jpg"]);
    // No published photo: null (the site shows the brand cover).
    items.find.mockResolvedValueOnce([photos[0]]);
    expect((await service.listAdmin()).map((a) => a.coverKey)).toEqual([null, null]);
  });

  it("creates an album with a trimmed name, a slug and the next order", async () => {
    const created = await service.create({ name: "  Gala   anual " });
    expect(albums.create).toHaveBeenCalledWith({ name: "Gala anual", slug: "gala-anual", sortOrder: 3, category: null });
    expect(created).toMatchObject({ name: "Gala anual", photoCount: 0 });
    expect(redis.del).toHaveBeenCalledWith("public:gallery");
  });

  it("keeps an explicit order", async () => {
    await service.create({ name: "Gala", sortOrder: 0 });
    expect(albums.create).toHaveBeenCalledWith(expect.objectContaining({ sortOrder: 0 }));
  });

  it("refuses a duplicate name ignoring case and spaces", async () => {
    await expect(service.create({ name: " treinos " })).rejects.toBeInstanceOf(ConflictException);
    await expect(service.create({ name: "TREINOS" })).rejects.toThrow(GALLERY_ALBUM_NAME_TAKEN);
    expect(albums.save).not.toHaveBeenCalled();
  });

  it("refuses an empty name", async () => {
    await expect(service.create({ name: "   " })).rejects.toBeInstanceOf(BadRequestException);
  });

  it("gives a colliding slug a -2 suffix", async () => {
    stored.push({ id: "al3", name: "Verão", slug: "verao", sortOrder: 3 });
    await service.create({ name: "Verao" });
    expect(albums.create).toHaveBeenCalledWith(expect.objectContaining({ slug: "verao-2" }));
  });

  it("renames: keeps the slug, clears the cache and marks DeepL translations to refresh", async () => {
    albums.save.mockImplementation(async (entity) => entity);
    const result = await service.update("al1", { name: "Treinos de verão" });
    expect(result).toMatchObject({ id: "al1", name: "Treinos de verão", slug: "treinos" });
    expect(redis.del).toHaveBeenCalledWith("public:gallery");
    expect(translations.enqueueStaleDeeplRefresh).toHaveBeenCalledWith("gallery_album", "al1");
  });

  it("changing only the order (or the same name) does not refresh translations", async () => {
    albums.save.mockImplementation(async (entity) => entity);
    await service.update("al1", { name: "Treinos", sortOrder: 5 });
    expect(albums.save).toHaveBeenCalledWith(expect.objectContaining({ sortOrder: 5 }));
    expect(translations.enqueueStaleDeeplRefresh).not.toHaveBeenCalled();
  });

  it("allows a case-only rename of the same album but not another album's name", async () => {
    albums.save.mockImplementation(async (entity) => entity);
    await expect(service.update("al1", { name: "TREINOS" })).resolves.toMatchObject({ name: "TREINOS" });
    await expect(service.update("al1", { name: "torneios" })).rejects.toBeInstanceOf(ConflictException);
  });

  it("sets the cover only to a photo of the same album, and null goes back to the first photo", async () => {
    items.findOne.mockResolvedValueOnce({ id: "g1" });
    const saved = await service.update("al1", { coverItemId: "g1" });
    expect(items.findOne).toHaveBeenCalledWith({ where: { id: "g1", albumId: "al1" }, select: { id: true } });
    expect(saved).toMatchObject({ coverItemId: "g1" });
    expect(redis.del).toHaveBeenCalledWith("public:gallery");

    items.findOne.mockResolvedValueOnce(null);
    await expect(service.update("al1", { coverItemId: "other-album-photo" })).rejects.toThrow(
      GALLERY_ALBUM_COVER_INVALID,
    );

    items.findOne.mockClear();
    await expect(service.update("al1", { coverItemId: null })).resolves.toMatchObject({ coverItemId: null });
    expect(items.findOne).not.toHaveBeenCalled();
    expect(translations.enqueueStaleDeeplRefresh).not.toHaveBeenCalled();
  });

  it("lists the album photos for the cover picker, in the site's order", async () => {
    albums.existsBy.mockResolvedValueOnce(true);
    items.find.mockResolvedValueOnce([{ id: "g1", imageKey: "gallery/1.jpg" }]);
    await expect(service.photos("al1")).resolves.toEqual([{ id: "g1", imageKey: "gallery/1.jpg" }]);
    expect(items.find).toHaveBeenCalledWith(
      expect.objectContaining({ where: { albumId: "al1" }, order: { sortOrder: "ASC", id: "ASC" } }),
    );
    albums.existsBy.mockResolvedValueOnce(false);
    await expect(service.photos("x")).rejects.toBeInstanceOf(NotFoundException);
  });

  it("sets and clears the category without touching the translations", async () => {
    await expect(service.create({ name: "Gala", category: "EVENT" })).resolves.toMatchObject({ category: "EVENT" });
    await expect(service.update("al1", { category: "COMPETITION" })).resolves.toMatchObject({ category: "COMPETITION" });
    await expect(service.update("al1", { category: null })).resolves.toMatchObject({ category: null });
    expect(translations.enqueueStaleDeeplRefresh).not.toHaveBeenCalled();
  });

  it("update and remove throw NotFound for unknown albums", async () => {
    await expect(service.update("x", { name: "A" })).rejects.toBeInstanceOf(NotFoundException);
    await expect(service.remove("x")).rejects.toBeInstanceOf(NotFoundException);
    expect(translations.deleteForEntity).not.toHaveBeenCalled();
  });

  it("delete leaves the photos without album and removes the album translations", async () => {
    await expect(service.remove("al1")).resolves.toEqual({ ok: true });
    expect(items.update).toHaveBeenCalledWith({ albumId: "al1" }, { albumId: null });
    expect(albums.remove).toHaveBeenCalledWith(stored[0]);
    expect(translations.deleteForEntity).toHaveBeenCalledWith("gallery_album", "al1");
    expect(redis.del).toHaveBeenCalledWith("public:gallery");
    expect(items.update.mock.invocationCallOrder[0]).toBeLessThan(
      albums.remove.mock.invocationCallOrder[0],
    );
  });

  describe("resolveForPhoto", () => {
    it("picks an existing album by name ignoring case", async () => {
      await expect(service.resolveForPhoto({ albumName: " TORNEIOS " })).resolves.toBe("al2");
      expect(albums.save).not.toHaveBeenCalled();
    });

    it("creates a new album for a new name", async () => {
      albums.save.mockImplementation(async (entity) => ({ id: "al9", ...entity }));
      await expect(service.resolveForPhoto({ albumName: "Gala 2026" })).resolves.toBe("al9");
      expect(albums.create).toHaveBeenCalledWith({ name: "Gala 2026", slug: "gala-2026", sortOrder: 3 });
    });

    it("an empty name or a null id means no album", async () => {
      await expect(service.resolveForPhoto({ albumName: "  " })).resolves.toBeNull();
      await expect(service.resolveForPhoto({ albumName: null })).resolves.toBeNull();
      await expect(service.resolveForPhoto({ albumId: null })).resolves.toBeNull();
      await expect(service.resolveForPhoto({ albumId: "" })).resolves.toBeNull();
    });

    it("checks that an album id exists", async () => {
      await expect(service.resolveForPhoto({ albumId: "al1" })).resolves.toBe("al1");
      await expect(service.resolveForPhoto({ albumId: "gone" })).rejects.toThrow(GALLERY_ALBUM_NOT_FOUND);
    });

    it("refuses a name longer than 80 characters", async () => {
      await expect(service.resolveForPhoto({ albumName: "a".repeat(81) })).rejects.toBeInstanceOf(
        BadRequestException,
      );
    });

    it("keeps the current album when nothing is sent", async () => {
      await expect(service.resolveForPhoto({})).resolves.toBeUndefined();
    });
  });
});
