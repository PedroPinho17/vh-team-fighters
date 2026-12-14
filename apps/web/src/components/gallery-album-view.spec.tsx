/** @vitest-environment jsdom */

import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { GalleryAlbumView, type AlbumViewCopy } from "./gallery-album-view";
import type { PublicGalleryItem } from "@/lib/gallery";

const copy: AlbumViewCopy = {
  allAlbums: "Todos os álbuns",
  shareAlbum: "Partilhar álbum",
  fullscreen: "Ver em ecrã inteiro",
  otherAlbums: "Outros álbuns",
  photoOne: "{count} foto",
  photoMany: "{count} fotos",
  videoOne: "{count} vídeo",
  videoMany: "{count} vídeos",
  photoNumber: "Foto {n}",
  videoNumber: "Vídeo {n}",
  playVideo: "Ver vídeo",
  close: "Fechar",
  previous: "Anterior",
  next: "Seguinte",
  position: "{current} / {total}",
  share: "Partilhar",
  download: "Descarregar",
  linkCopied: "Link copiado.",
  thumbnails: "Miniaturas",
  photoAlt: "Foto",
  video: "Vídeo",
};

const album = { id: "al1", slug: "treinos", name: "Treinos" };
const items: PublicGalleryItem[] = [
  { id: "g1", imageKey: "gallery/1.jpg", alt: "Pódio", album, createdAt: "2026-03-01T10:00:00Z" },
  { id: "g2", imageKey: "gallery/2.jpg", alt: null, album, createdAt: "2026-04-01T10:00:00Z" },
  { id: "g3", imageKey: "gallery/3.jpg", videoKey: "gallery/3.mp4", alt: null, album, createdAt: null },
];

function renderView(list = items, extra: Partial<Parameters<typeof GalleryAlbumView>[0]> = {}) {
  return render(
    <GalleryAlbumView
      album={{ name: "Treinos", items: list }}
      categoryLabel="Treinos"
      otherAlbums={[]}
      copy={copy}
      locale="pt"
      {...extra}
    />,
  );
}

const viewer = () => screen.getByTestId("gallery-viewer");
const viewerOpen = () => viewer().hasAttribute("open");

describe("GalleryAlbumView", () => {
  beforeEach(() => window.history.replaceState(null, "", "/galeria/treinos"));
  afterEach(cleanup);

  it("shows the category pill and counts photos and videos apart", () => {
    renderView();
    expect(screen.getByTestId("album-category").textContent).toBe("Treinos");
    expect(screen.getByRole("heading", { level: 1, name: "Treinos" })).toBeTruthy();
    const meta = screen.getByTestId("album-meta").textContent ?? "";
    expect(meta).toContain("2 fotos · 1 vídeo");
    expect(screen.getByTestId("album-back").getAttribute("href")).toBe("/galeria");
  });

  it("hides the video part when there are no videos, and the pill without category", () => {
    renderView(items.slice(0, 2), { categoryLabel: null });
    expect(screen.getByTestId("album-meta").textContent).not.toContain("vídeo");
    expect(screen.queryByTestId("album-category")).toBeNull();
  });

  it("lays the items out as a mosaic of buttons, the first one 2×2, videos with ▶", () => {
    renderView();
    const tiles = within(screen.getByTestId("album-mosaic")).getAllByRole("button");
    expect(tiles.map((t) => t.getAttribute("aria-label"))).toEqual(["Pódio", "Foto 2", "Vídeo 3"]);
    expect(tiles[0].className).toContain("md:row-span-2");
    expect(tiles[2].querySelector("video[preload='metadata']")).toBeTruthy();
  });

  it("an album with one item shows it at full width, without mosaic or a repeated cover", () => {
    const { container } = renderView(items.slice(0, 1));
    expect(screen.queryByTestId("album-mosaic")).toBeNull();
    expect(screen.getByTestId("album-single").querySelector("img")?.className).toContain("max-h-[70vh]");
    expect(container.querySelectorAll("img[src*='gallery/1.jpg']")).toHaveLength(1);
    expect(screen.getByTestId("album-meta").textContent).toContain("1 foto");
  });

  it("the viewer opens on item 1, moves with the arrows keys and closes with Esc", () => {
    renderView();
    const fullscreen = screen.getByRole("button", { name: "Ver em ecrã inteiro" });
    fullscreen.focus();
    fireEvent.click(fullscreen);
    expect(viewerOpen()).toBe(true);
    expect(within(viewer()).getByText("1 / 3")).toBeTruthy();
    expect(document.activeElement?.getAttribute("aria-label")).toBe("Fechar");
    expect(within(viewer()).getByRole("button", { name: "Anterior" }).hasAttribute("disabled")).toBe(true);

    fireEvent.keyDown(viewer(), { key: "ArrowRight" });
    expect(within(viewer()).getByText("2 / 3")).toBeTruthy();
    expect(window.location.search).toBe("?foto=g2");
    fireEvent.keyDown(viewer(), { key: "ArrowRight" });
    expect(within(viewer()).getByTestId("gallery-viewer-video")).toBeTruthy();
    expect(within(viewer()).getByRole("button", { name: "Seguinte" }).hasAttribute("disabled")).toBe(true);
    fireEvent.keyDown(viewer(), { key: "ArrowLeft" });
    expect(within(viewer()).getByText("2 / 3")).toBeTruthy();

    fireEvent.keyDown(viewer(), { key: "Escape" });
    expect(viewerOpen()).toBe(false);
    expect(window.location.search).toBe("");
    expect(document.activeElement).toBe(fullscreen);
  });

  it("keeps the focus inside the viewer with Tab", () => {
    renderView();
    fireEvent.click(screen.getByRole("button", { name: "Pódio" }));
    const close = within(viewer()).getByRole("button", { name: "Fechar" });
    const thumbs = within(within(viewer()).getByRole("group", { name: "Miniaturas" })).getAllByRole("button");
    const last = thumbs[thumbs.length - 1];
    last.focus();
    fireEvent.keyDown(viewer(), { key: "Tab" });
    expect(document.activeElement).toBe(within(viewer()).getByRole("button", { name: "Partilhar" }));
    expect(close).toBeTruthy();
  });

  it("opens the photo of a shared link (?foto=<id>)", () => {
    window.history.replaceState(null, "", "/galeria/treinos?foto=g2");
    renderView();
    expect(viewerOpen()).toBe(true);
    expect(within(viewer()).getByText("2 / 3")).toBeTruthy();
    expect(within(viewer()).getByTestId("gallery-viewer-image").getAttribute("alt")).toBe("Foto");
  });

  it("lists other albums as links with their date and counts", () => {
    renderView(items, {
      otherAlbums: [
        { id: "al2", slug: "gala", name: "Gala", coverKey: "gallery/9.jpg", latestDate: null, photos: 4, videos: 0 },
      ],
    });
    const section = screen.getByRole("region", { name: "Outros álbuns" });
    const link = within(section).getByRole("link");
    expect(link.getAttribute("href")).toBe("/galeria/gala");
    expect(link.textContent).toContain("4 fotos");
  });
});
