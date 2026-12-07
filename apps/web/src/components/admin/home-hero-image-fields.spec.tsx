import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { HomeHeroImageFields } from "./home-hero-image-fields";

vi.mock("@/components/krajee-file-input", () => ({
  KrajeeFileInput: (props: { label: string; hint?: string }) => (
    <div data-testid="file-input">
      {props.label}
      {props.hint}
    </div>
  ),
}));

vi.mock("@/lib/utils", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/utils")>();
  return {
    ...actual,
    mediaUrl: (key?: string | null) => (key ? `https://cdn.example/${key}` : null),
  };
});

const base = {
  heroImageKey: "home/crest.png" as string | null,
  onHeroImageKeyChange: () => {},
  onHeroImageModeChange: () => {},
  heroImagePosition: "center",
  onHeroImagePositionChange: () => {},
  mediaVersion: null as string | null,
};

describe("HomeHeroImageFields", () => {
  it("shows the focal-point selector in BACKGROUND mode", () => {
    const html = renderToStaticMarkup(
      <HomeHeroImageFields {...base} heroImageMode="BACKGROUND" />,
    );
    expect(html).toContain("Zona da imagem a mostrar");
    expect(html).toContain('id="heroImagePosition"');
    expect(html).toContain("Fotografia atrás do título");
    expect(html).not.toContain("Pré-visualização da imagem");
  });

  it("hides the focal-point selector in FEATURE mode and shows a full preview", () => {
    const html = renderToStaticMarkup(
      <HomeHeroImageFields {...base} heroImageMode="FEATURE" />,
    );
    expect(html).not.toContain("Zona da imagem a mostrar");
    expect(html).not.toContain('id="heroImagePosition"');
    expect(html).toContain('id="heroFeaturePreviewLabel"');
    expect(html).toContain("aria-labelledby=\"heroFeaturePreviewLabel\"");
    expect(html).toContain("Emblema ou logótipo");
    expect(html).toContain("https://cdn.example/home/crest.png");
  });

  it("keeps the resolution status region mounted", () => {
    const html = renderToStaticMarkup(
      <HomeHeroImageFields {...base} heroImageMode="BACKGROUND" />,
    );
    expect(html).toContain('data-testid="hero-image-resolution-warning"');
    expect(html).toContain('role="status"');
  });

  it("renders both display-mode radio options", () => {
    const html = renderToStaticMarkup(
      <HomeHeroImageFields {...base} heroImageMode="BACKGROUND" />,
    );
    expect(html).toContain("Como mostrar a imagem");
    expect(html).toContain("Foto de fundo a toda a largura");
    expect(html).toContain("Imagem ao lado do texto");
  });
});
