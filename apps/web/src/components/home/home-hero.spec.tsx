import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { HomeHero, buildHomeHeroStats } from "./home-hero";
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
  heroTitle: "Treina com campeões",
  heroSubtitle: "Começa do zero",
  bodyText: "",
  ctaPrimaryLabel: "Inscrever",
  ctaPrimaryHref: "/contactos",
  ctaSecondaryLabel: "Ver horários",
  ctaSecondaryHref: "/horarios",
};

const stats = {
  modalityCount: 6,
  foundedYear: 2014,
  trainingDaysLabel: "Seg–Sáb",
};

const nextSlot = {
  id: "s1",
  day: "MONDAY" as const,
  startTime: "18:30",
  endTime: "20:00",
  modality: "Kickboxing",
};

describe("HomeHero", () => {
  it("renders the two-column redesign with stats and next-training card", () => {
    const html = renderToStaticMarkup(
      <HomeHero
        locale="pt"
        home={baseHome}
        heroImage="https://cdn.example/hero.jpg"
        clubName="VH Team Fighters"
        stats={stats}
        today="MONDAY"
        nextSlot={nextSlot}
      />,
    );
    expect(html).toContain('data-testid="home-hero"');
    expect(html).toContain('data-testid="home-hero-copy"');
    expect(html).toContain('data-testid="home-hero-media"');
    expect(html).toContain('data-testid="home-hero-stats"');
    expect(html).toContain('data-testid="home-hero-next-training"');
    expect(html).toContain("Hoje · Próximo treino");
    expect(html).toContain("18:30–20:00");
    expect(html).toContain("Kickboxing");
    expect(html).toContain("2014");
    expect(html).toContain("Seg–Sáb");
    expect(html).toContain("rounded-2xl");
    expect(html).toContain("max-w-[1200px]");
  });

  it("shows a branded cover when there is no hero image", () => {
    const html = renderToStaticMarkup(
      <HomeHero
        locale="pt"
        home={baseHome}
        heroImage={null}
        clubName="VH Team Fighters"
        stats={stats}
        today="MONDAY"
        nextSlot={null}
      />,
    );
    expect(html).toContain('data-testid="brand-cover"');
    expect(html).not.toContain('data-testid="home-hero-next-training"');
  });
});

describe("buildHomeHeroStats", () => {
  it("computes modality count, founded year and training day range", () => {
    const result = buildHomeHeroStats("pt", {
      modalityCount: 3,
      foundedYear: 2017,
      slots: [
        { id: "1", day: "MONDAY", startTime: "18:30", endTime: "20:00", modality: "Boxe" },
        { id: "2", day: "FRIDAY", startTime: "18:30", endTime: "20:00", modality: "Boxe" },
        { id: "3", day: "SATURDAY", startTime: "09:00", endTime: "10:30", modality: "MMA" },
      ],
    });
    expect(result.modalityCount).toBe(3);
    expect(result.foundedYear).toBe(2017);
    expect(result.trainingDaysLabel).toBe("Seg–Sáb");
  });
});
