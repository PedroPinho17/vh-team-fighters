/** @vitest-environment jsdom */

import { cleanup, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { BrandCover } from "./brand-cover";

vi.mock("next/image", () => ({
  default: (props: { src: string; alt: string; className?: string }) => (
    // eslint-disable-next-line @next/next/no-img-element
    <img src={props.src} alt={props.alt} className={props.className} data-testid="next-image" />
  ),
}));

describe("BrandCover", () => {
  afterEach(() => {
    cleanup();
  });

  it("without imageSrc keeps the wordmark and red baseline", () => {
    render(<BrandCover clubName="VH Team Fighters" subtitle="Clube" />);

    const cover = screen.getByTestId("brand-cover");
    expect(cover.textContent).toContain("VH Team Fighters");
    expect(cover.textContent).toContain("Clube");
    expect(screen.queryByTestId("brand-cover-logo")).toBeNull();
    expect(screen.queryByTestId("next-image")).toBeNull();
    expect(cover.querySelector(".bg-accent")).toBeTruthy();
  });

  it("with imageSrc shows the logo instead of the wordmark", () => {
    render(
      <BrandCover
        clubName="VH Team Fighters"
        subtitle="Associação"
        imageSrc="https://media.example.com/branding/assoc.png"
        imageAlt="Logótipo da Associação VH Team Fighters"
      />,
    );

    const cover = screen.getByTestId("brand-cover");
    expect(within(cover).queryByText("VH Team Fighters")).toBeNull();
    expect(screen.getByTestId("brand-cover-logo")).toBeTruthy();
    const img = screen.getByTestId("next-image");
    expect(img.getAttribute("src")).toContain("branding/assoc.png");
    expect(img.getAttribute("alt")).toBe("Logótipo da Associação VH Team Fighters");
    expect(img.className).toContain("object-contain");
  });
});
