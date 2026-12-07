import type { HeroImageMode } from "@vh/shared";

/** Upload hint under the home hero image field, by display mode. */
export function heroImageUploadHint(mode: HeroImageMode): string {
  if (mode === "FEATURE") {
    return "Emblema ou logótipo ao lado do texto, sempre inteiro. Sem imagem, usa o fundo escuro.";
  }
  return "Fotografia atrás do título, a ocupar toda a largura. Sem imagem, usa o fundo escuro.";
}

/** Selecting a radio option notifies the parent; position is owned by the parent and kept. */
export function selectHeroImageMode(
  mode: HeroImageMode,
  onHeroImageModeChange: (mode: HeroImageMode) => void,
): void {
  onHeroImageModeChange(mode);
}

type ImageSizeListener = {
  onLoad: (width: number, height: number) => void;
  onError: () => void;
};

type ImageLike = {
  naturalWidth: number;
  naturalHeight: number;
  onload: ((this: ImageLike, ev: Event) => unknown) | null;
  onerror: OnErrorEventHandler;
  src: string;
};

type ImageCtor = new () => ImageLike;

/**
 * Load natural dimensions for a preview URL. Returns a cancel function.
 * Injectable Image constructor for unit tests.
 */
export function bindHeroImageNaturalSize(
  url: string | null,
  listener: ImageSizeListener,
  ImageCtor: ImageCtor = globalThis.Image as unknown as ImageCtor,
): () => void {
  let cancelled = false;
  if (!url) {
    listener.onError();
    return () => {
      cancelled = true;
    };
  }
  const img = new ImageCtor();
  img.onload = () => {
    if (!cancelled) listener.onLoad(img.naturalWidth, img.naturalHeight);
  };
  img.onerror = () => {
    if (!cancelled) listener.onError();
  };
  img.src = url;
  return () => {
    cancelled = true;
  };
}
