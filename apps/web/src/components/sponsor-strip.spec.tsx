/** @vitest-environment jsdom */

import { cleanup, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { t } from "@/lib/i18n";
import type { PublicSponsor } from "@/lib/site-content";
import { SponsorStrip, type SponsorStripCopy } from "./sponsor-strip";

vi.mock("@/components/ui/media-image", () => ({
  MediaImage: ({ src, alt, className }: { src: string; alt: string; className?: string }) => (
    // eslint-disable-next-line @next/next/no-img-element -- test stub for next/image
    <img src={src} alt={alt} className={className} />
  ),
}));

afterEach(cleanup);

const pt = t("pt");
const copy: SponsorStripCopy = {
  eyebrow: pt.sponsors.title,
  title: pt.sponsors.homeTitle,
  flatTitle: pt.sponsors.flatTitle,
  intro: pt.sponsors.homeIntro,
  seeAll: pt.footer.seeAll,
  gold: pt.sponsors.tiers.OURO,
  bandTitle: pt.sponsors.bandTitle,
  bandText: pt.sponsors.bandText,
  bandCta: pt.sponsors.bandCta,
};

const sp = (id: string, tier: PublicSponsor["tier"], order = 0): PublicSponsor => ({
  id,
  name: `Empresa ${id}`,
  logoUrl: `sponsors/${id}.png`,
  tier,
  order,
});

describe("SponsorStrip (homepage)", () => {
  it("renders nothing without active sponsors", () => {
    const { container } = render(<SponsorStrip sponsors={[]} copy={copy} />);
    expect(container.innerHTML).toBe("");
  });

  it("with tiers: Ouro in big plates with the label, Prata and Bronze in small plates", () => {
    render(
      <SponsorStrip
        sponsors={[sp("o1", "OURO"), sp("o2", "OURO", 1), sp("p1", "PRATA"), sp("b1", "BRONZE")]}
        copy={copy}
      />,
    );
    const section = screen.getByTestId("home-sponsors");
    expect(section.getAttribute("data-mode")).toBe("tiers");
    expect(screen.getByRole("heading", { name: "Quem nos apoia" })).toBeTruthy();
    expect(screen.getByRole("link", { name: /Ver todos/ }).getAttribute("href")).toBe("/patrocinadores");

    const gold = screen.getByTestId("home-sponsors-gold");
    expect(gold.className).toContain("sm:grid-cols-2");
    const goldPlates = within(gold).getAllByTestId("sponsor-plate");
    expect(goldPlates).toHaveLength(2);
    goldPlates.forEach((plate) => {
      expect(plate.getAttribute("data-height")).toBe("120");
      expect(plate.textContent).toContain("Ouro");
    });

    const rest = screen.getByTestId("home-sponsors-rest");
    expect(rest.className).toContain("grid-cols-2");
    expect(rest.className).toContain("lg:grid-cols-4");
    const small = within(rest).getAllByTestId("sponsor-plate");
    expect(small.map((p) => p.getAttribute("data-height"))).toEqual(["72", "72"]);
    expect(rest.textContent).not.toMatch(/Prata|Bronze/);
  });

  it("all in one tier: one grid of equal plates, «Os nossos patrocinadores», no tier labels", () => {
    render(<SponsorStrip sponsors={[sp("a", "OURO"), sp("b", "OURO", 1), sp("c", "OURO", 2)]} copy={copy} />);
    expect(screen.getByTestId("home-sponsors").getAttribute("data-mode")).toBe("flat");
    expect(screen.getByRole("heading", { name: "Os nossos patrocinadores" })).toBeTruthy();
    expect(screen.queryByTestId("home-sponsors-gold")).toBeNull();
    const plates = within(screen.getByTestId("home-sponsors-flat")).getAllByTestId("sponsor-plate");
    expect(new Set(plates.map((p) => p.getAttribute("data-height")))).toEqual(new Set(["72"]));
    expect(screen.getByTestId("home-sponsors").textContent).not.toContain("Ouro");
  });

  it("shows logos in colour on the light plate (no grayscale)", () => {
    const { container } = render(<SponsorStrip sponsors={[sp("a", "OURO"), sp("b", "PRATA")]} copy={copy} />);
    expect(container.innerHTML).not.toContain("grayscale");
    const plate = screen.getAllByTestId("sponsor-plate")[0];
    expect(plate.className).toContain("bg-[#F4F1EA]");
    expect(plate.className).toContain("rounded-[10px]");
    expect(container.querySelector("img")?.className).toContain("object-contain");
  });

  it("ends with the «A tua empresa pode estar aqui» band linking to #ser-patrocinador", () => {
    render(<SponsorStrip sponsors={[sp("a", "BRONZE")]} copy={copy} />);
    expect(screen.getByText("A tua empresa pode estar aqui")).toBeTruthy();
    expect(screen.getByTestId("home-sponsors-become").getAttribute("href")).toBe("/patrocinadores#ser-patrocinador");
    expect(screen.getByTestId("home-sponsors-become").textContent).toBe("Ser patrocinador");
  });
});
