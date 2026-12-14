import { describe, expect, it } from "vitest";
import {
  albumCountParts,
  albumStats,
  formatDuration,
  groupAlbums,
  mosaicTileClass,
  otherAlbums,
  photoUrl,
} from "./gallery-album-view";
import type { PublicGalleryItem } from "./gallery";

const copy = { photoOne: "{count} foto", photoMany: "{count} fotos", videoOne: "{count} vídeo", videoMany: "{count} vídeos" };

describe("albumStats and albumCountParts", () => {
  it("counts photos and videos apart and keeps the most recent date", () => {
    const stats = albumStats([
      { createdAt: "2026-03-01T10:00:00Z" },
      { videoKey: "gallery/v.mp4", createdAt: "2026-05-02T10:00:00Z" },
      { createdAt: null },
      { videoKey: "  " },
    ]);
    expect(stats).toEqual({ photos: 3, videos: 1, latestDate: "2026-05-02T10:00:00Z" });
    expect(albumCountParts(stats, copy)).toEqual(["3 fotos", "1 vídeo"]);
  });

  it("hides the part that is 0", () => {
    expect(albumCountParts({ photos: 1, videos: 0 }, copy)).toEqual(["1 foto"]);
    expect(albumCountParts({ photos: 0, videos: 2 }, copy)).toEqual(["2 vídeos"]);
    expect(albumCountParts({ photos: 0, videos: 0 }, copy)).toEqual([]);
  });
});

describe("mosaicTileClass", () => {
  it("makes the 1st item 2×2 and, from the 5th on, one wide item every 5", () => {
    const classes = Array.from({ length: 15 }, (_, i) => mosaicTileClass(i, 15));
    expect(classes[0]).toBe("col-span-2 md:row-span-2");
    const wide = classes.flatMap((c, i) => (c === "md:col-span-2" ? [i] : []));
    expect(wide).toEqual([4, 9, 14]);
  });

  it("with 4 items widens the last one so the block has no hole", () => {
    expect(mosaicTileClass(3, 4)).toBe("md:col-span-2");
    expect(mosaicTileClass(3, 6)).toBe("");
  });
});

describe("formatDuration and photoUrl", () => {
  it("formats seconds as m:ss or h:mm:ss", () => {
    expect(formatDuration(42.4)).toBe("0:42");
    expect(formatDuration(725)).toBe("12:05");
    expect(formatDuration(3723)).toBe("1:02:03");
    expect(formatDuration(Number.NaN)).toBe("");
  });

  it("sets and removes ?foto keeping the other parameters", () => {
    expect(photoUrl("https://x.pt/galeria/treinos?a=1", "g2")).toBe("https://x.pt/galeria/treinos?a=1&foto=g2");
    expect(photoUrl("https://x.pt/galeria/treinos?foto=g2&a=1", null)).toBe("https://x.pt/galeria/treinos?a=1");
  });
});

describe("otherAlbums", () => {
  it("returns the 4 most recent albums except the current one, with their counts", () => {
    const items: PublicGalleryItem[] = ["a", "b", "c", "d", "e", "f"].map((id, i) => ({
      id: `g${id}`,
      imageKey: `gallery/${id}.jpg`,
      videoKey: id === "b" ? "gallery/b.mp4" : null,
      createdAt: `2026-0${i + 1}-01T00:00:00Z`,
      album: { id, slug: id, name: id.toUpperCase(), sortOrder: i },
    }));
    const albums = groupAlbums(items);
    const others = otherAlbums(albums, "f");
    expect(others.map((a) => a.id)).toEqual(["e", "d", "c", "b"]);
    expect(others.find((a) => a.id === "b")).toMatchObject({ photos: 0, videos: 1, slug: "b" });
  });
});
