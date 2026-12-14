/** @vitest-environment jsdom */

import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const { uploadVideo, uploadImage, captureVideoPoster } = vi.hoisted(() => ({
  uploadVideo: vi.fn(),
  uploadImage: vi.fn(),
  captureVideoPoster: vi.fn(),
}));
vi.mock("@/lib/admin-api", () => ({
  uploadVideo: (...a: unknown[]) => uploadVideo(...a),
  uploadImage: (...a: unknown[]) => uploadImage(...a),
}));
vi.mock("@/lib/video-poster", () => ({ captureVideoPoster: (...a: unknown[]) => captureVideoPoster(...a) }));

import { GalleryGrid } from "./gallery-grid";
import { GalleryVideoField } from "./admin/gallery-video-field";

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

const items = [
  { id: "p1", imageKey: "gallery/1.jpg", alt: "Treino", album: null },
  { id: "v1", imageKey: "gallery/capa.webp", videoKey: "gallery/comp.mp4", alt: "Melhores momentos", album: null },
];

afterEach(() => cleanup());
beforeEach(() => vi.clearAllMocks());

describe("GalleryGrid with videos", () => {
  it("marks a video tile with a play badge and an accessible name", () => {
    render(<GalleryGrid items={items} labels={labels} />);
    const tile = screen.getByRole("button", { name: "Ver vídeo: Melhores momentos" });
    expect(tile.getAttribute("data-gallery-kind")).toBe("video");
    expect(document.querySelector('[data-gallery-kind="photo"]')).not.toBeNull();
  });

  it("opens the player with the video and its cover; the arrows on the player do not change item", () => {
    render(<GalleryGrid items={items} labels={labels} />);
    fireEvent.click(screen.getByRole("button", { name: "Ver vídeo: Melhores momentos" }));
    const player = screen.getByTestId("gallery-video-player") as HTMLVideoElement;
    expect(player.getAttribute("src")).toContain("gallery/comp.mp4");
    expect(player.getAttribute("poster")).toContain("gallery/capa.webp");
    expect(player.controls).toBe(true);
    expect(player.getAttribute("aria-label")).toBe("Melhores momentos");

    fireEvent.keyDown(player, { key: "ArrowRight" });
    expect(screen.getByTestId("gallery-video-player")).toBeTruthy();
    fireEvent.keyDown(window, { key: "ArrowRight" });
    expect(screen.queryByTestId("gallery-video-player")).toBeNull();
  });
});

describe("GalleryVideoField (backoffice)", () => {
  const file = (type = "video/mp4", size = 5_000_000) => {
    const f = new File(["x"], "comp.mp4", { type });
    Object.defineProperty(f, "size", { value: size });
    return f;
  };
  const pick = async (f: File) => {
    await act(async () => {
      fireEvent.change(screen.getByTestId("gallery-video-input"), { target: { files: [f] } });
    });
  };

  it("uploads the video, makes its cover from a frame and reports both keys", async () => {
    const onUploaded = vi.fn();
    uploadVideo.mockImplementation(async (_f: File, progress: (n: number) => void) => {
      progress(0.5);
      return { key: "gallery/v.mp4", publicUrl: null };
    });
    const poster = new File(["p"], "capa.webp", { type: "image/webp" });
    captureVideoPoster.mockResolvedValue(poster);
    uploadImage.mockResolvedValue({ key: "gallery/capa.webp", publicUrl: null });
    render(<GalleryVideoField videoKey={null} onUploaded={onUploaded} onRemove={vi.fn()} />);
    await pick(file());
    await waitFor(() => expect(onUploaded).toHaveBeenCalledWith({ videoKey: "gallery/v.mp4", posterKey: "gallery/capa.webp" }));
    expect(uploadImage).toHaveBeenCalledWith(poster, "gallery");
  });

  it("still keeps the video when the browser cannot make the cover, and says so", async () => {
    const onUploaded = vi.fn();
    uploadVideo.mockResolvedValue({ key: "gallery/v.webm", publicUrl: null });
    captureVideoPoster.mockRejectedValue(new Error("decode"));
    render(<GalleryVideoField videoKey={null} onUploaded={onUploaded} onRemove={vi.fn()} />);
    await pick(file("video/webm"));
    await waitFor(() => expect(onUploaded).toHaveBeenCalledWith({ videoKey: "gallery/v.webm", posterKey: null }));
    expect(screen.getByText(/escolhe uma imagem de capa/)).toBeTruthy();
  });

  it("refuses other formats and files over 100 MB before uploading", async () => {
    render(<GalleryVideoField videoKey={null} onUploaded={vi.fn()} onRemove={vi.fn()} />);
    await pick(file("video/quicktime"));
    expect(screen.getByRole("alert").textContent).toMatch(/MP4 ou WebM/);
    await pick(file("video/mp4", 101 * 1024 * 1024));
    expect(screen.getByRole("alert").textContent).toMatch(/100 MB/);
    expect(uploadVideo).not.toHaveBeenCalled();
  });

  it("shows the upload error", async () => {
    uploadVideo.mockRejectedValue(new Error("Não foi possível enviar o vídeo. Tenta novamente."));
    render(<GalleryVideoField videoKey={null} onUploaded={vi.fn()} onRemove={vi.fn()} />);
    await pick(file());
    expect((await screen.findByRole("alert")).textContent).toMatch(/Não foi possível enviar/);
  });

  it("previews the current video and can remove it", () => {
    const onRemove = vi.fn();
    render(<GalleryVideoField videoKey="gallery/v.mp4" onUploaded={vi.fn()} onRemove={onRemove} />);
    expect(screen.getByTestId("gallery-video-preview").getAttribute("src")).toContain("gallery/v.mp4");
    fireEvent.click(screen.getByRole("button", { name: "Remover vídeo" }));
    expect(onRemove).toHaveBeenCalled();
    expect(screen.getByRole("button", { name: "Substituir vídeo" })).toBeTruthy();
  });
});
