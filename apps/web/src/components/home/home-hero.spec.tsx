import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { HomeHero } from "./home-hero";
import type { HomeData } from "./types";

vi.mock("next/image", () => ({
  default: function MockImage(props: {
    src: string;
    alt: string;
    className?: string;
    priority?: boolean;
    sizes?: string;
    fill?: boolean;
    unoptimized?: boolean;
  }) {
    const { src, alt, className, priority, sizes, fill, unoptimized } = props;
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={src}
        alt={alt}
        className={className}
        data-priority={priority ? "true" : undefined}
        data-sizes={sizes}
        data-fill={fill ? "true" : undefined}
        data-unoptimized={unoptimized ? "true" : undefined}
      />
    );
  },
}));

const baseHome: HomeData = {
  heroTitle: "VH Team",
  heroSubtitle: "Treina",
  bodyText: "",
  ctaPrimaryLabel: "Inscrever",
  ctaPrimaryHref: "/contactos",
};

describe("HomeHero", () => {
  it("BACKGROUND applies overlay and cover styles", () => {
    const html = renderToStaticMarkup(
      <HomeHero
        locale="pt"
        home={{ ...baseHome, heroImagePosition: "top left", heroImageMode: "BACKGROUND" }}
        heroImage="https://cdn.example/hero.jpg"
      />,
    );
    expect(html).toContain('data-testid="home-hero-background"');
    expect(html).toContain('data-testid="hero-overlay"');
    expect(html).toContain("background-position:top left");
    expect(html).toContain("background-image:url(https://cdn.example/hero.jpg)");
  });

  it("falls back to center when position is missing or invalid", () => {
    const missing = renderToStaticMarkup(
      <HomeHero locale="pt" home={baseHome} heroImage="https://cdn.example/hero.jpg" />,
    );
    expect(missing).toContain("background-position:center");

    const invalid = renderToStaticMarkup(
      <HomeHero
        locale="pt"
        home={{ ...baseHome, heroImagePosition: "nope" }}
        heroImage="https://cdn.example/hero.jpg"
      />,
    );
    expect(invalid).toContain("background-position:center");
  });

  it("FEATURE renders a contained uncropped image beside the text and stacks on mobile", () => {
    const html = renderToStaticMarkup(
      <HomeHero
        locale="pt"
        home={{ ...baseHome, heroImageMode: "FEATURE" }}
        heroImage="https://cdn.example/crest.png"
        clubName="VH Team Fighters"
      />,
    );
    expect(html).toContain('data-testid="home-hero-feature"');
    expect(html).toContain('data-testid="home-hero-feature-media"');
    expect(html).toContain('data-testid="home-hero-feature-copy"');
    expect(html).toContain("object-contain");
    expect(html).toContain("aspect-square");
    // Explicit width (max-w + w-full), not a shrink-to-fit card wrapping the fill image.
    expect(html).toMatch(/home-hero-feature-media[\s\S]*?w-full max-w-\[280px\] md:max-w-\[460px\]/);
    expect(html).not.toContain("rounded-lg border border-cream/10");
    expect(html).toContain('src="https://cdn.example/crest.png"');
    expect(html).toContain('alt="Emblema de VH Team Fighters"');
    expect(html).toContain("bg-gradient-to-br");
    expect(html).not.toContain("background-image");
    expect(html).not.toContain('data-testid="hero-overlay"');
  });

  it("with no image renders the gradient-only BACKGROUND layout", () => {
    const html = renderToStaticMarkup(
      <HomeHero
        locale="pt"
        home={{ ...baseHome, heroImageMode: "FEATURE", heroImagePosition: "top" }}
        heroImage={null}
      />,
    );
    expect(html).toContain('data-testid="home-hero-background"');
    expect(html).not.toContain("background-position");
    expect(html).not.toContain("background-image");
    expect(html).not.toContain('data-testid="home-hero-feature"');
  });
});
