/** @vitest-environment jsdom */

import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { PUBLIC_MODULE_DEFAULTS } from "@/lib/modules";
import type { PublicSponsor } from "@/lib/site-content";
import { FooterSponsorsStrip } from "./footer-sponsors-strip";
import { SiteFooter } from "./site-footer";

const pathname = vi.hoisted(() => ({ value: "/" as string | null }));
vi.mock("next/navigation", () => ({
  usePathname: () => pathname.value,
  useRouter: () => ({ push: vi.fn(), refresh: vi.fn(), replace: vi.fn(), prefetch: vi.fn() }),
  useSearchParams: () => new URLSearchParams(),
}));

vi.mock("@/components/ui/media-image", () => ({
  MediaImage: ({ src, alt, className }: { src: string; alt: string; className?: string }) => (
    // eslint-disable-next-line @next/next/no-img-element -- test stub for next/image
    <img src={src} alt={alt} className={className} />
  ),
}));

afterEach(cleanup);

const sponsors: PublicSponsor[] = [
  { id: "a", name: "Talhos", logoUrl: "sponsors/a.png", tier: "OURO", order: 0 },
  { id: "b", name: "Café", logoUrl: "sponsors/b.png", tier: "PRATA", order: 1 },
];

describe("footer sponsors strip", () => {
  it("is hidden on the homepage, which has its own sponsors section", () => {
    pathname.value = "/";
    render(<FooterSponsorsStrip sponsors={sponsors} label="Patrocinadores" seeAll="Ver todos" />);
    expect(screen.queryByTestId("footer-sponsors")).toBeNull();
  });

  it("stays on every other page, with the logos in colour", () => {
    pathname.value = "/eventos";
    render(<FooterSponsorsStrip sponsors={sponsors} label="Patrocinadores" seeAll="Ver todos" />);
    const strip = screen.getByTestId("footer-sponsors");
    expect(strip.querySelectorAll("img")).toHaveLength(2);
    expect(strip.innerHTML).not.toContain("grayscale");
  });

  it("in the footer: off on the homepage, on elsewhere; the footer link stays", () => {
    const modules = { ...PUBLIC_MODULE_DEFAULTS, sponsors: true };
    pathname.value = "/";
    const { unmount } = render(<SiteFooter modules={modules} sponsors={sponsors} />);
    expect(screen.queryByTestId("footer-sponsors")).toBeNull();
    expect(screen.getAllByRole("link", { name: "Patrocinadores" }).length).toBeGreaterThan(0);
    unmount();

    pathname.value = "/historia";
    render(<SiteFooter modules={modules} sponsors={sponsors} />);
    expect(screen.getByTestId("footer-sponsors")).toBeTruthy();
  });

  it("without the module there is no strip and no footer link", () => {
    pathname.value = "/eventos";
    render(<SiteFooter modules={{ ...PUBLIC_MODULE_DEFAULTS, sponsors: false }} sponsors={sponsors} />);
    expect(screen.queryByTestId("footer-sponsors")).toBeNull();
    expect(screen.queryByRole("link", { name: "Patrocinadores" })).toBeNull();
  });
});
