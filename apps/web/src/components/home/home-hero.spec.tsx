/** @vitest-environment jsdom */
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
  it("never renders an unsafe button link (falls back to /contactos, hides the second button)", () => {
    const html = renderToStaticMarkup(
      <HomeHero
        locale="pt"
        home={{ ...baseHome, ctaPrimaryHref: "javascript:alert(1)", ctaSecondaryHref: "//evil.example" }}
        heroImage="https://cdn.example/hero.jpg"
        clubName="VH Team Fighters"
        stats={stats}
        today="MONDAY"
        nextSlot={nextSlot}
      />,
    );
    expect(html).not.toContain("javascript:");
    expect(html).not.toContain("evil.example");
    expect(html).toContain('href="/contactos"');
    expect(html).not.toContain("Ver horários");
  });

  it("puts next-training in the stats row, not over the media", () => {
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
    expect(html).toContain('data-testid="home-hero-stats"');
    expect(html).toContain('data-testid="home-hero-next-training"');
    expect(html).toContain("Hoje · Próximo treino");
    expect(html).toContain("18:30–20:00");
    expect(html).toContain("Kickboxing");
    expect(html).toContain("2014");
    expect(html).toContain("Seg–Sáb");
    expect(html).toContain("md:grid-cols-[minmax(0,1.15fr)_minmax(0,0.85fr)]");
    // Next training lives inside the stats row, not absolute over the image.
    const statsIdx = html.indexOf('data-testid="home-hero-stats"');
    const nextIdx = html.indexOf('data-testid="home-hero-next-training"');
    const mediaIdx = html.indexOf('data-testid="home-hero-media"');
    expect(nextIdx).toBeGreaterThan(statsIdx);
    expect(html.slice(mediaIdx, mediaIdx + 800)).not.toContain("home-hero-next-training");
  });

  it.each(["pt", "en", "es", "fr"] as const)(
    "places the next-training card by column width, not by label length (%s)",
    (locale) => {
      const html = renderToStaticMarkup(
        <HomeHero
          locale={locale}
          home={baseHome}
          heroImage="https://cdn.example/hero.jpg"
          clubName="VH Team Fighters"
          stats={stats}
          today="MONDAY"
          nextSlot={nextSlot}
        />,
      );
      const doc = new DOMParser().parseFromString(html, "text/html");
      const statsBox = doc.querySelector('[data-testid="home-hero-stats"]')!;
      const row = doc.querySelector('[data-testid="home-hero-stats-row"]')!;
      const list = doc.querySelector('[data-testid="home-hero-stat-list"]')!;
      const card = doc.querySelector('[data-testid="home-hero-next-training"]')!;
      // Container query on the hero column: side by side from 38rem, stacked below it.
      expect(statsBox.className).toContain("@container");
      expect(row.className).toContain("@[38rem]:flex-row");
      // In the side-by-side row the stats never wrap: long labels wrap inside their stat.
      expect(list.className).toContain("@[38rem]:flex-nowrap");
      expect(card.parentElement).toBe(row);
      for (const stat of Array.from(list.children)) {
        expect(stat.className).not.toContain("shrink-0");
        expect(stat.querySelector("p")!.className).toContain("whitespace-nowrap");
      }
    },
  );

  it("renders FEATURE crest freely without a bordered media card", () => {
    const html = renderToStaticMarkup(
      <HomeHero
        locale="pt"
        home={{ ...baseHome, heroImageMode: "FEATURE" }}
        heroImage="https://cdn.example/crest.png"
        clubName="VH Team Fighters"
        stats={stats}
        today="MONDAY"
        nextSlot={null}
      />,
    );
    expect(html).toContain('data-hero-mode="FEATURE"');
    expect(html).toContain('data-testid="home-hero-feature"');
    expect(html).toContain("object-contain");
    expect(html).not.toContain('data-testid="home-hero-background"');
  });

  it("keeps BACKGROUND mode as a framed photo with overlay", () => {
    const html = renderToStaticMarkup(
      <HomeHero
        locale="pt"
        home={{ ...baseHome, heroImageMode: "BACKGROUND" }}
        heroImage="https://cdn.example/hero.jpg"
        clubName="VH Team Fighters"
        stats={stats}
        today="MONDAY"
        nextSlot={null}
      />,
    );
    expect(html).toContain('data-hero-mode="BACKGROUND"');
    expect(html).toContain('data-testid="home-hero-background"');
    expect(html).toContain("object-cover");
    expect(html).toContain("rounded-2xl");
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
    expect(html).toContain("VH Team Fighters");
    expect(html).not.toContain('data-testid="brand-cover-logo"');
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
