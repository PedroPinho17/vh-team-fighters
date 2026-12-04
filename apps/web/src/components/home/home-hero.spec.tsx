import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { HomeHero } from "./home-hero";
import type { HomeData } from "./types";

const baseHome: HomeData = {
  heroTitle: "VH Team",
  heroSubtitle: "Treina",
  bodyText: "",
  ctaPrimaryLabel: "Inscrever",
  ctaPrimaryHref: "/contactos",
};

describe("HomeHero backgroundPosition", () => {
  it("applies heroImagePosition as backgroundPosition", () => {
    const html = renderToStaticMarkup(
      <HomeHero
        locale="pt"
        home={{ ...baseHome, heroImagePosition: "top left" }}
        heroImage="https://cdn.example/hero.jpg"
      />,
    );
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

  it("does not set background styles without an image", () => {
    const html = renderToStaticMarkup(
      <HomeHero locale="pt" home={{ ...baseHome, heroImagePosition: "top" }} heroImage={null} />,
    );
    expect(html).not.toContain("background-position");
    expect(html).not.toContain("background-image");
  });
});
