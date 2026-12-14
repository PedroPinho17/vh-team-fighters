import { describe, expect, it } from "vitest";
import { DEFAULT_HOME_SECTION_ORDER, DEFAULT_HOME_SECTION_VISIBILITY } from "@/lib/home-sections";
import { buildHomeUpdatePayload } from "./home-admin-payload";
import { homeClubPillarsDefaults } from "./home-club-pillars";

const fields = {
  heroTitle: "VH",
  heroSubtitle: "Sub",
  bodyText: "Body",
  ctaPrimaryLabel: "CTA",
  ctaPrimaryHref: "/contactos",
  ctaSecondaryLabel: "",
  ctaSecondaryHref: "",
  clubIntro: "Intro",
  clubHeading: "O nosso clube",
  clubLinkLabel: "Conhece a nossa história",
  clubPillar1Icon: "dumbbell",
  clubPillar1Title: "Base técnica",
  clubPillar1Text: "Fundamentos.",
  clubPillar2Icon: "sparkles",
  clubPillar2Title: "Condição física",
  clubPillar2Text: "Força.",
  clubPillar3Icon: "shield",
  clubPillar3Title: "Mentalidade",
  clubPillar3Text: "Foco.",
  quickInfoCtaLabel: "",
};

describe("buildHomeUpdatePayload", () => {
  it("sends the backoffice login image, null when none is chosen", () => {
    const base = {
      fields,
      sectionOrder: DEFAULT_HOME_SECTION_ORDER,
      sectionVisibility: DEFAULT_HOME_SECTION_VISIBILITY,
      heroImageKey: null,
      heroImagePosition: null,
      heroImageMode: "BACKGROUND" as const,
      logoKey: null,
      faviconKey: null,
    };
    expect(buildHomeUpdatePayload({ ...base, loginImageKey: "branding/login.jpg" }).loginImageKey).toBe("branding/login.jpg");
    expect(buildHomeUpdatePayload(base).loginImageKey).toBeNull();
  });

  it("includes normalized heroImagePosition with the rest of the form", () => {
    const payload = buildHomeUpdatePayload({
      fields,
      sectionOrder: DEFAULT_HOME_SECTION_ORDER,
      sectionVisibility: DEFAULT_HOME_SECTION_VISIBILITY,
      heroImageKey: "home/hero.jpg",
      heroImagePosition: "Top Left",
      heroImageMode: "FEATURE",
      logoKey: null,
      faviconKey: null,
    });
    expect(payload.heroImagePosition).toBe("top left");
    expect(payload.heroImageMode).toBe("FEATURE");
    expect(payload.heroImageKey).toBe("home/hero.jpg");
    expect(payload.ctaSecondaryLabel).toBeNull();
    expect(payload.clubIntro).toBe("Intro");
    expect(payload.clubHeading).toBe("O nosso clube");
    expect(payload.clubPillar1Icon).toBe("dumbbell");
    expect(payload.clubPillar1Title).toBe("Base técnica");
  });

  it("sends null heroImagePosition when cleared and normalizes mode", () => {
    const payload = buildHomeUpdatePayload({
      fields,
      sectionOrder: DEFAULT_HOME_SECTION_ORDER,
      sectionVisibility: DEFAULT_HOME_SECTION_VISIBILITY,
      heroImageKey: null,
      heroImagePosition: null,
      heroImageMode: "BACKGROUND",
      logoKey: null,
      faviconKey: null,
    });
    expect(payload.heroImagePosition).toBeNull();
    expect(payload.heroImageMode).toBe("BACKGROUND");
  });

  it("sends null for empty club pillar fields (UI_COPY fallback)", () => {
    const payload = buildHomeUpdatePayload({
      fields: {
        ...fields,
        clubHeading: "  ",
        clubLinkLabel: "",
        clubPillar1Icon: "",
        clubPillar1Title: "   ",
        clubPillar1Text: "",
        clubPillar2Icon: "",
        clubPillar2Title: "",
        clubPillar2Text: "",
        clubPillar3Icon: "",
        clubPillar3Title: "",
        clubPillar3Text: "",
      },
      sectionOrder: DEFAULT_HOME_SECTION_ORDER,
      sectionVisibility: DEFAULT_HOME_SECTION_VISIBILITY,
      heroImageKey: null,
      heroImagePosition: null,
      heroImageMode: "BACKGROUND",
      logoKey: null,
      faviconKey: null,
    });
    expect(payload.clubHeading).toBeNull();
    expect(payload.clubLinkLabel).toBeNull();
    expect(payload.clubPillar1Icon).toBeNull();
    expect(payload.clubPillar1Title).toBeNull();
    expect(payload.clubPillar3Text).toBeNull();
  });

  it("keeps untouched pt defaults as null so EN/ES/FR keep their own UI_COPY", () => {
    const defaults = homeClubPillarsDefaults();
    const payload = buildHomeUpdatePayload({
      fields: { ...fields, ...defaults, clubPillar2Title: "  Forma física  " },
      sectionOrder: DEFAULT_HOME_SECTION_ORDER,
      sectionVisibility: DEFAULT_HOME_SECTION_VISIBILITY,
      heroImageKey: null,
      heroImagePosition: null,
      heroImageMode: "BACKGROUND",
      logoKey: null,
      faviconKey: null,
    });
    for (const key of Object.keys(defaults) as (keyof typeof defaults)[]) {
      if (key === "clubPillar2Title") continue;
      expect(payload[key]).toBeNull();
    }
    expect(payload.clubPillar2Title).toBe("Forma física");
  });
});
