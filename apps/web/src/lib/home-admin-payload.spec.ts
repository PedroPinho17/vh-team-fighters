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
});
