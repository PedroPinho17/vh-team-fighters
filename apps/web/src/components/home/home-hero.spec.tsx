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
  }) {
    const { src, alt, className, priority, sizes } = props;
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={src}
        alt={alt}
        className={className}
        data-priority={priority ? "true" : undefined}
        data-sizes={sizes}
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
  it("BACKGROUND applies heroImagePosition, overlay and cover styles", () => {
    const html = renderToStaticMarkup(
      <HomeHero
        locale="pt"
        home={{ ...baseHome, heroImagePosition: "top left", heroImageMode: "BACKGROUND" }}
        heroImage="https://cdn.example/hero.jpg"
      />,
    );
    expect(html).toContain("background-position:top left");
    expect(html).toContain("background-image:url(https://cdn.example/hero.jpg)");
    expect(html).toContain('data-testid="hero-overlay"');
    expect(html).toContain("bg-ink/75");
    expect(html).toContain("bg-cover");
    expect(html).not.toContain("object-contain");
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
      />,
    );
    expect(html).toContain("object-contain");
    expect(html).toContain("md:grid-cols-2");
    expect(html).toContain("order-1 flex justify-center md:order-2");
    expect(html).toContain("order-2 md:order-1");
    expect(html).toContain('src="https://cdn.example/crest.png"');
    expect(html).toContain("max-h-[280px]");
    expect(html).toContain("md:max-h-[460px]");
    expect(html).not.toContain("background-image");
    expect(html).not.toContain('data-testid="hero-overlay"');
    expect(html).toContain("bg-cream/[0.04]");
  });

  it("with no image renders the gradient-only BACKGROUND layout", () => {
    const html = renderToStaticMarkup(
      <HomeHero
        locale="pt"
        home={{ ...baseHome, heroImageMode: "FEATURE", heroImagePosition: "top" }}
        heroImage={null}
      />,
    );
    expect(html).not.toContain("background-position");
    expect(html).not.toContain("background-image");
    expect(html).not.toContain("object-contain");
    expect(html).toContain("bg-ink");
    expect(html).toContain("min-h-[100svh]");
  });
});
