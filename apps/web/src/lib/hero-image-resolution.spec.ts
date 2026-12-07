import { describe, expect, it } from "vitest";
import { heroImageResolutionWarning } from "./hero-image-resolution";

describe("heroImageResolutionWarning", () => {
  it("BACKGROUND warns with real dimensions when width is under 1600", () => {
    expect(heroImageResolutionWarning("BACKGROUND", 576, 1024)).toBe(
      "Esta imagem tem 576 × 1024 px. Para fundo recomenda-se pelo menos 1920 × 1080 px, na horizontal.",
    );
  });

  it("BACKGROUND is silent at 1600+ width", () => {
    expect(heroImageResolutionWarning("BACKGROUND", 1600, 900)).toBeNull();
    expect(heroImageResolutionWarning("BACKGROUND", 1920, 1080)).toBeNull();
  });

  it("FEATURE warns only when the longest side is under 600", () => {
    expect(heroImageResolutionWarning("FEATURE", 400, 500)).toBe(
      "Esta imagem tem 400 × 500 px. Para emblemas recomenda-se pelo menos 600 px no lado maior.",
    );
    expect(heroImageResolutionWarning("FEATURE", 600, 400)).toBeNull();
    expect(heroImageResolutionWarning("FEATURE", 300, 800)).toBeNull();
  });

  it("ignores invalid dimensions", () => {
    expect(heroImageResolutionWarning("BACKGROUND", 0, 1080)).toBeNull();
    expect(heroImageResolutionWarning("FEATURE", Number.NaN, 100)).toBeNull();
  });
});
