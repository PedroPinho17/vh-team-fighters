/** Longest side of the generated cover (px): enough for the gallery lightbox. */
export const POSTER_MAX_SIDE = 1600;

/** Cover size that keeps the video's shape and fits POSTER_MAX_SIDE. */
export function posterSize(width: number, height: number, maxSide = POSTER_MAX_SIDE) {
  if (width <= 0 || height <= 0) return null;
  const scale = Math.min(1, maxSide / Math.max(width, height));
  return { width: Math.round(width * scale), height: Math.round(height * scale) };
}

/** Moment of the frame used as cover: 1 s in, or the middle of a shorter clip. */
export function posterTime(duration: number, preferred = 1): number {
  if (!Number.isFinite(duration) || duration <= 0) return 0;
  return Math.min(preferred, duration / 2);
}

function once(target: HTMLVideoElement, event: string, timeoutMs: number): Promise<void> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      cleanup();
      reject(new Error("timeout"));
    }, timeoutMs);
    const ok = () => {
      cleanup();
      resolve();
    };
    const fail = () => {
      cleanup();
      reject(new Error("decode"));
    };
    function cleanup() {
      clearTimeout(timer);
      target.removeEventListener(event, ok);
      target.removeEventListener("error", fail);
    }
    target.addEventListener(event, ok);
    target.addEventListener("error", fail);
  });
}

/**
 * A frame of the chosen video as a WebP (or JPEG) image, made in the browser: the cover of a
 * gallery video without asking the admin for one. Rejects when the browser cannot decode
 * the file (e.g. WebM on older Safari); the admin then picks a cover by hand.
 */
export async function captureVideoPoster(file: File, timeoutMs = 15_000): Promise<File> {
  const url = URL.createObjectURL(file);
  const video = document.createElement("video");
  video.muted = true;
  video.playsInline = true;
  video.preload = "auto";
  try {
    video.src = url;
    await once(video, "loadeddata", timeoutMs);
    const at = posterTime(video.duration);
    if (at > 0) {
      const seeked = once(video, "seeked", timeoutMs);
      video.currentTime = at;
      await seeked;
    }
    const size = posterSize(video.videoWidth, video.videoHeight);
    if (!size) throw new Error("size");
    const canvas = document.createElement("canvas");
    canvas.width = size.width;
    canvas.height = size.height;
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("canvas");
    ctx.drawImage(video, 0, 0, size.width, size.height);
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/webp", 0.85));
    // Safari without WebP encoding returns PNG: fall back to JPEG (smaller, accepted by the API).
    const image =
      blob && blob.type === "image/webp"
        ? blob
        : await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.85));
    if (!image) throw new Error("encode");
    const ext = image.type === "image/webp" ? "webp" : "jpg";
    return new File([image], `capa.${ext}`, { type: image.type });
  } finally {
    video.removeAttribute("src");
    video.load();
    URL.revokeObjectURL(url);
  }
}
