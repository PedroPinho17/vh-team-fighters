import { describe, expect, it } from "vitest";
import {
  galleryAlbumKey,
  galleryAlbumSlug,
  groupLegacyAlbums,
  uniqueGalleryAlbumSlug,
} from "./gallery-album-slug";

describe("gallery album slugs", () => {
  it("builds ASCII slugs and falls back to album", () => {
    expect(galleryAlbumSlug("Torneio de Verão 2024")).toBe("torneio-de-verao-2024");
    expect(galleryAlbumSlug("  Ação!  ")).toBe("acao");
    expect(galleryAlbumSlug("!!!")).toBe("album");
  });

  it("adds -2, -3 when a slug is taken", () => {
    expect(uniqueGalleryAlbumSlug("Treinos", [])).toBe("treinos");
    expect(uniqueGalleryAlbumSlug("Treinos", ["treinos"])).toBe("treinos-2");
    expect(uniqueGalleryAlbumSlug("Treinos", ["treinos", "treinos-2"])).toBe("treinos-3");
  });

  it("compares names without case or extra spaces", () => {
    expect(galleryAlbumKey("  Treino   Livre ")).toBe("treino livre");
  });
});

describe("groupLegacyAlbums", () => {
  it("merges case variants under the most used spelling and orders A-Z", () => {
    const groups = groupLegacyAlbums([
      { album: "treinos", count: 1 },
      { album: "Treinos", count: 3 },
      { album: "Treinos ", count: "1" },
      { album: "Árbitros", count: 2 },
      { album: "Bar", count: 1 },
      { album: "   ", count: 4 },
      { album: null, count: 9 },
    ]);
    expect(groups).toEqual([
      { name: "Árbitros", slug: "arbitros", sortOrder: 1, variants: ["Árbitros"] },
      { name: "Bar", slug: "bar", sortOrder: 2, variants: ["Bar"] },
      {
        name: "Treinos",
        slug: "treinos",
        sortOrder: 3,
        variants: ["treinos", "Treinos", "Treinos "],
      },
    ]);
  });

  it("prefers the capitalised spelling on a tie", () => {
    const [group] = groupLegacyAlbums([
      { album: "gala", count: 2 },
      { album: "Gala", count: 2 },
    ]);
    expect(group.name).toBe("Gala");
  });

  it("gives different names that slug alike unique slugs", () => {
    const groups = groupLegacyAlbums([
      { album: "Verão", count: 1 },
      { album: "Verao", count: 1 },
    ]);
    expect(groups.map((g) => g.slug).sort()).toEqual(["verao", "verao-2"]);
  });
});
