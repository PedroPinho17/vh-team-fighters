/** @vitest-environment jsdom */

import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { HeroCrest, HERO_CREST_FRAME_CLASS } from "./hero-crest";

vi.mock("next/image", () => ({
  default: (props: {
    src: string;
    alt: string;
    className?: string;
    width?: number;
    height?: number;
    sizes?: string;
    priority?: boolean;
    fetchPriority?: string;
    "data-testid"?: string;
  }) => (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={props.src}
      alt={props.alt}
      className={props.className}
      width={props.width}
      height={props.height}
      data-sizes={props.sizes}
      data-priority={props.priority ? "true" : undefined}
      data-fetch-priority={props.fetchPriority}
      data-testid={props["data-testid"]}
    />
  ),
}));

describe("HeroCrest", () => {
  afterEach(() => {
    cleanup();
  });

  it("renders a free-floating crest with história sizing and object-contain", () => {
    render(
      <HeroCrest
        src="https://media.example.com/branding/logo.png"
        alt="Emblema"
        crestTestId="history-header-crest"
        logoTestId="history-header-logo"
      />,
    );

    const frame = screen.getByTestId("history-header-crest");
    expect(frame.className).toContain("max-w-[260px]");
    expect(frame.className).toContain("md:max-w-[400px]");
    expect(HERO_CREST_FRAME_CLASS).toContain("max-w-[260px]");
    expect(frame.className).not.toMatch(/border|bg-panel|rounded-2xl/);

    const img = screen.getByTestId("history-header-logo");
    expect(img.getAttribute("src")).toContain("branding/logo.png");
    expect(img.getAttribute("alt")).toBe("Emblema");
    expect(img.className).toContain("object-contain");
    expect(img.className).not.toContain("mix-blend-lighten");
  });

  it("applies mix-blend-lighten when requested (association logo on dark bg)", () => {
    render(
      <HeroCrest
        src="https://media.example.com/branding/assoc.jpg"
        alt="Logótipo da Associação VH Team Fighters"
        crestTestId="association-hero-crest"
        logoTestId="association-hero-logo"
        blendLighten
      />,
    );

    const img = screen.getByTestId("association-hero-logo");
    expect(img.className).toContain("mix-blend-lighten");
    expect(img.className).toContain("object-contain");
    expect(img.getAttribute("alt")).toBe("Logótipo da Associação VH Team Fighters");
  });

  it("is fetched first: it is always a page hero, usually the LCP", () => {
    render(
      <HeroCrest
        src="https://media.example.com/branding/assoc.jpg"
        alt="Emblema"
        crestTestId="association-hero-crest"
        logoTestId="association-hero-logo"
      />,
    );
    const img = screen.getByTestId("association-hero-logo");
    expect(img.getAttribute("data-priority")).toBe("true");
    expect(img.getAttribute("data-fetch-priority")).toBe("high");
    expect(img.getAttribute("data-sizes")).toBe("(max-width: 768px) 260px, 400px");
  });
});
