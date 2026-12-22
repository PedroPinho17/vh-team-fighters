/** @vitest-environment jsdom */
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { DEFAULT_BRAND_CONFIG, resolveBrandConfig } from "@vh/shared";
import { BrandProvider, useBrand } from "./brand-provider";
import { BrandCover } from "./brand-cover";

afterEach(() => cleanup());

function Probe() {
  const brand = useBrand();
  return (
    <p data-testid="probe">
      {brand.clubName} | {brand.associationName} | {brand.accent}
    </p>
  );
}

describe("BrandProvider / useBrand", () => {
  it("falls back to the VH Team Fighters defaults outside a provider", () => {
    render(<Probe />);
    expect(screen.getByTestId("probe").textContent).toBe(
      `${DEFAULT_BRAND_CONFIG.clubName} | ${DEFAULT_BRAND_CONFIG.associationName} | ${DEFAULT_BRAND_CONFIG.accent}`,
    );
  });

  it("hands the server brand to client components", () => {
    const brand = resolveBrandConfig({ CLUB_NAME: "Dragões do Norte", CLUB_ACCENT: "#1d4ed8" });
    render(
      <BrandProvider brand={brand}>
        <Probe />
      </BrandProvider>,
    );
    expect(screen.getByTestId("probe").textContent).toBe(
      "Dragões do Norte | Associação Dragões do Norte | #1d4ed8",
    );
  });

  it("names BrandCover after the brand when no club name is given", () => {
    const brand = resolveBrandConfig({ CLUB_NAME: "Dragões do Norte" });
    const { container } = render(
      <BrandProvider brand={brand}>
        <BrandCover />
      </BrandProvider>,
    );
    expect(container.textContent).toContain("Dragões do Norte");
    cleanup();
    const plain = render(<BrandCover clubName="  " />);
    expect(plain.container.textContent).toContain("VH Team Fighters");
  });
});
