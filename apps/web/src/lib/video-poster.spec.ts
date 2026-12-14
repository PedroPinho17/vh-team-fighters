/** @vitest-environment jsdom */

import { afterEach, describe, expect, it, vi } from "vitest";
import { captureVideoPoster, posterSize, posterTime, POSTER_MAX_SIDE } from "./video-poster";

describe("poster maths", () => {
  it("keeps the shape and fits the longest side", () => {
    expect(posterSize(3840, 2160)).toEqual({ width: POSTER_MAX_SIDE, height: 900 });
    expect(posterSize(1080, 1920)).toEqual({ width: 900, height: POSTER_MAX_SIDE });
    expect(posterSize(640, 360)).toEqual({ width: 640, height: 360 });
    expect(posterSize(0, 360)).toBeNull();
  });

  it("takes a frame 1 s in, or the middle of a short clip", () => {
    expect(posterTime(30)).toBe(1);
    expect(posterTime(1)).toBe(0.5);
    expect(posterTime(Number.NaN)).toBe(0);
    expect(posterTime(0)).toBe(0);
  });
});

/** A <video> that "decodes" on the next tick, and a canvas that encodes to the asked type. */
function fakeMedia(opts: { fail?: boolean; webp?: boolean } = {}) {
  const real = document.createElement.bind(document);
  const drawImage = vi.fn();
  vi.spyOn(document, "createElement").mockImplementation(((tag: string) => {
    if (tag === "video") {
      const el = real("video") as HTMLVideoElement;
      Object.defineProperty(el, "duration", { value: 12 });
      Object.defineProperty(el, "videoWidth", { value: 1920 });
      Object.defineProperty(el, "videoHeight", { value: 1080 });
      Object.defineProperty(el, "load", { value: vi.fn() });
      let time = 0;
      Object.defineProperty(el, "currentTime", {
        get: () => time,
        set: (v: number) => {
          time = v;
          setTimeout(() => el.dispatchEvent(new Event("seeked")));
        },
      });
      Object.defineProperty(el, "src", {
        set: () => setTimeout(() => el.dispatchEvent(new Event(opts.fail ? "error" : "loadeddata"))),
        get: () => "",
      });
      return el;
    }
    if (tag === "canvas") {
      const el = real("canvas") as HTMLCanvasElement;
      el.getContext = (() => ({ drawImage })) as never;
      el.toBlob = ((cb: (b: Blob | null) => void, type: string) =>
        cb(new Blob(["x"], { type: type === "image/webp" && opts.webp === false ? "image/png" : type }))) as never;
      return el;
    }
    return real(tag);
  }) as typeof document.createElement);
  URL.createObjectURL = vi.fn(() => "blob:video");
  URL.revokeObjectURL = vi.fn();
  return { drawImage };
}

afterEach(() => vi.restoreAllMocks());

describe("captureVideoPoster", () => {
  const video = new File(["v"], "comp.mp4", { type: "video/mp4" });

  it("draws the frame at 1 s, scaled, as WebP", async () => {
    const { drawImage } = fakeMedia();
    const poster = await captureVideoPoster(video);
    expect(poster.type).toBe("image/webp");
    expect(poster.name).toBe("capa.webp");
    expect(drawImage).toHaveBeenCalledWith(expect.anything(), 0, 0, 1600, 900);
    expect(URL.revokeObjectURL).toHaveBeenCalledWith("blob:video");
  });

  it("falls back to JPEG where the browser cannot encode WebP", async () => {
    fakeMedia({ webp: false });
    const poster = await captureVideoPoster(video);
    expect(poster.type).toBe("image/jpeg");
    expect(poster.name).toBe("capa.jpg");
  });

  it("rejects when the browser cannot decode the video", async () => {
    fakeMedia({ fail: true });
    await expect(captureVideoPoster(video)).rejects.toThrow("decode");
    expect(URL.revokeObjectURL).toHaveBeenCalled();
  });
});
