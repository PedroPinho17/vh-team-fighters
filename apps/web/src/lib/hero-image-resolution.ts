import type { HeroImageMode } from "@vh/shared";

/**
 * Calm inline warning when the uploaded hero image is below the recommended
 * size for the chosen display mode. Returns null when dimensions look fine.
 */
export function heroImageResolutionWarning(
  mode: HeroImageMode,
  width: number,
  height: number,
): string | null {
  if (!Number.isFinite(width) || !Number.isFinite(height) || width <= 0 || height <= 0) {
    return null;
  }
  const w = Math.round(width);
  const h = Math.round(height);

  if (mode === "BACKGROUND" && w < 1600) {
    return `Esta imagem tem ${w} × ${h} px. Para fundo recomenda-se pelo menos 1920 × 1080 px, na horizontal.`;
  }

  if (mode === "FEATURE" && Math.max(w, h) < 600) {
    return `Esta imagem tem ${w} × ${h} px. Para emblemas recomenda-se pelo menos 600 px no lado maior.`;
  }

  return null;
}
