import { describe, expect, it } from "vitest";
import { DEFAULT_HOME_SECTION_ORDER, DEFAULT_HOME_SECTION_VISIBILITY } from "@/lib/home-sections";
import { buildHomeUpdatePayload } from "./home-admin-payload";

const fields = {
  heroTitle: "VH",
  heroSubtitle: "Sub",
  bodyText: "Body",
  ctaPrimaryLabel: "CTA",
  ctaPrimaryHref: "/contactos",
  ctaSecondaryLabel: "",
  ctaSecondaryHref: "",
  clubIntro: "Intro",
  clubHeading: "O clube",
  clubLinkLabel: "Conhece a nossa história",
  clubPillar1Icon: "crosshair",
  clubPillar1Title: "Técnica",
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
    expect(payload.clubHeading).toBe("O clube");
    expect(payload.clubPillar1Icon).toBe("crosshair");
    expect(payload.clubPillar1Title).toBe("Técnica");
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
});
