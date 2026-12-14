/** @vitest-environment jsdom */

import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { GalleryAlbums, groupAlbums } from "./gallery-albums";
import type { PublicGalleryItem } from "@/lib/gallery";

const labels = {
  empty: "Sem fotos",
  photoAlt: "Foto",
  enlarged: "Ampliada",
  close: "Fechar",
  previous: "Anterior",
  next: "Seguinte",
  position: "{current} de {total}",
  video: "Vídeo",
  playVideo: "Ver vídeo",
};
const albumCopy = {
  photoCount: "{count} photos",
  photoCountOne: "{count} photo",
  albumsLabel: "Albums",
  allAlbums: "All",
  openAlbum: "Open album",
};

/** Same photos in Portuguese and as the English overlay returns them (al2 has no translation). */
function photos(lang: "pt" | "en"): PublicGalleryItem[] {
  const treinos = { id: "al1", slug: "treinos", name: lang === "en" ? "Training" : "Treinos", sortOrder: 2 };
  const torneios = { id: "al2", slug: "torneios", name: "Torneios", sortOrder: 1 };
  return [
    { id: "g1", imageKey: "gallery/1.jpg", alt: null, album: treinos },
    { id: "g2", imageKey: "gallery/2.jpg", alt: null, album: { ...treinos } },
    { id: "g3", imageKey: "gallery/3.jpg", alt: null, album: torneios },
    { id: "g4", imageKey: "gallery/4.jpg", alt: null, album: null },
  ];
}

const chips = () =>
  screen
    .getByRole("group", { name: "Albums" })
    .querySelectorAll("button[data-album]");

describe("GalleryAlbums", () => {
  afterEach(cleanup);

  it("groups by album id and follows the admin order", () => {
    const groups = groupAlbums(photos("en"), "en");
    expect(groups.map((g) => [g.id, g.name, g.items.length])).toEqual([
      ["al2", "Torneios", 1],
      ["al1", "Training", 2],
    ]);
  });

  it("uses the cover chosen in the backoffice, or the first photo when it is not in the album", () => {
    const withCover = (coverItemId: string | null) =>
      photos("pt").map((p) => (p.album?.id === "al1" ? { ...p, album: { ...p.album, coverItemId } } : p));
    const coverOf = (items: PublicGalleryItem[]) => groupAlbums(items).find((g) => g.id === "al1")?.coverKey;
    expect(coverOf(withCover("g2"))).toBe("gallery/2.jpg");
    expect(coverOf(withCover(null))).toBe("gallery/1.jpg");
    // Unpublished, deleted or moved to another album: not among the photos, so the first one.
    expect(coverOf(withCover("g3"))).toBe("gallery/1.jpg");
    expect(coverOf(withCover("gone"))).toBe("gallery/1.jpg");
  });

  it("shows translated album names with the Portuguese name as fallback", () => {
    render(<GalleryAlbums items={photos("en")} labels={labels} albumCopy={albumCopy} locale="en" />);
    expect([...chips()].map((b) => b.textContent)).toEqual(["Torneios", "Training"]);
    expect(screen.getByText("2 photos")).toBeTruthy();
  });

  it("keeps the album filter when the language changes (keyed by id, not by name)", () => {
    const { rerender } = render(
      <GalleryAlbums items={photos("pt")} labels={labels} albumCopy={albumCopy} locale="pt" />,
    );
    fireEvent.click(screen.getByRole("button", { name: "Treinos" }));
    expect(screen.getByRole("button", { name: "Treinos" }).getAttribute("aria-pressed")).toBe("true");

    rerender(<GalleryAlbums items={photos("en")} labels={labels} albumCopy={albumCopy} locale="en" />);
    const training = screen.getByRole("button", { name: "Training" });
    expect(training.getAttribute("aria-pressed")).toBe("true");
    expect(training.getAttribute("data-album")).toBe("treinos");
    expect(screen.queryByRole("heading", { name: "Torneios" })).toBeNull();
  });

  it("opens an album and shows its translated name", () => {
    render(<GalleryAlbums items={photos("en")} labels={labels} albumCopy={albumCopy} locale="en" />);
    fireEvent.click(screen.getByRole("heading", { name: "Training" }).closest("button")!);
    expect(screen.getByRole("heading", { level: 2, name: "Training" })).toBeTruthy();
  });

  it("opens an album with its cover, the photo count and the site's button back to the albums", () => {
    render(<GalleryAlbums items={photos("pt")} labels={labels} albumCopy={albumCopy} locale="pt" />);
    fireEvent.click(screen.getByRole("heading", { name: "Treinos" }).closest("button")!);
    const cover = screen.getByTestId("album-cover");
    expect(decodeURIComponent(cover.querySelector("img")?.getAttribute("src") ?? "")).toContain("gallery/1.jpg");
    expect(cover.textContent).toContain("2 photos");
    const back = screen.getByTestId("album-back");
    expect(back.className).toContain("border-line-strong");
    fireEvent.click(back);
    expect(screen.queryByTestId("album-cover")).toBeNull();
    expect(screen.getByRole("group", { name: "Albums" })).toBeTruthy();
  });

  it("without albums keeps the plain grid", () => {
    render(
      <GalleryAlbums
        items={[{ id: "g", imageKey: "gallery/x.jpg", album: null }]}
        labels={labels}
        albumCopy={albumCopy}
        locale="pt"
      />,
    );
    expect(screen.queryByRole("group", { name: "Albums" })).toBeNull();
  });
});
