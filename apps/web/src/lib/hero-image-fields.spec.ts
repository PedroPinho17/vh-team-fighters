import { describe, expect, it, vi } from "vitest";
import {
  bindHeroImageNaturalSize,
  heroImageUploadHint,
  selectHeroImageMode,
} from "./hero-image-fields";
import { heroImageResolutionWarning } from "./hero-image-resolution";
import { buildHomeUpdatePayload } from "./home-admin-payload";
import { DEFAULT_HOME_SECTION_ORDER, DEFAULT_HOME_SECTION_VISIBILITY } from "./home-sections";

const fields = {
  heroTitle: "VH",
  heroSubtitle: "Sub",
  bodyText: "Body",
  ctaPrimaryLabel: "Inscrever",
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

describe("heroImageUploadHint", () => {
  it("returns mode-specific copy", () => {
    expect(heroImageUploadHint("BACKGROUND")).toContain("Fotografia atrás do título");
    expect(heroImageUploadHint("FEATURE")).toContain("Emblema ou logótipo");
  });
});

describe("selectHeroImageMode", () => {
  it("notifies FEATURE when that radio is chosen", () => {
    const onChange = vi.fn();
    selectHeroImageMode("FEATURE", onChange);
    expect(onChange).toHaveBeenCalledWith("FEATURE");
  });

  it("keeps heroImagePosition across BACKGROUND → FEATURE → BACKGROUND in the payload", () => {
    let mode: "BACKGROUND" | "FEATURE" = "BACKGROUND";
    const position = "50% 20%";
    selectHeroImageMode("FEATURE", (next) => {
      mode = next;
    });
    expect(mode).toBe("FEATURE");
    let payload = buildHomeUpdatePayload({
      fields,
      sectionOrder: DEFAULT_HOME_SECTION_ORDER,
      sectionVisibility: DEFAULT_HOME_SECTION_VISIBILITY,
      heroImageKey: "home/crest.png",
      heroImagePosition: position,
      heroImageMode: mode,
      logoKey: null,
      faviconKey: null,
    });
    expect(payload.heroImageMode).toBe("FEATURE");
    expect(payload.heroImagePosition).toBe("50% 20%");

    selectHeroImageMode("BACKGROUND", (next) => {
      mode = next;
    });
    payload = buildHomeUpdatePayload({
      fields,
      sectionOrder: DEFAULT_HOME_SECTION_ORDER,
      sectionVisibility: DEFAULT_HOME_SECTION_VISIBILITY,
      heroImageKey: "home/crest.png",
      heroImagePosition: position,
      heroImageMode: mode,
      logoKey: null,
      faviconKey: null,
    });
    expect(payload.heroImageMode).toBe("BACKGROUND");
    expect(payload.heroImagePosition).toBe("50% 20%");
  });
});

describe("bindHeroImageNaturalSize", () => {
  it("reports dimensions on load and clears on error", () => {
    type Handler = (() => void) | null;
    const instances: Array<{
      onload: Handler;
      onerror: Handler;
      src: string;
      naturalWidth: number;
      naturalHeight: number;
    }> = [];

    class StubImage {
      onload: Handler = null;
      onerror: Handler = null;
      src = "";
      naturalWidth = 576;
      naturalHeight = 1024;
      constructor() {
        instances.push(this);
      }
    }

    const onLoad = vi.fn();
    const onError = vi.fn();
    const cancel = bindHeroImageNaturalSize(
      "https://cdn.example/crest.png",
      { onLoad, onError },
      StubImage as never,
    );

    expect(instances).toHaveLength(1);
    instances[0]!.onload?.();
    expect(onLoad).toHaveBeenCalledWith(576, 1024);
    expect(heroImageResolutionWarning("BACKGROUND", 576, 1024)).toContain("576 × 1024");

    onLoad.mockClear();
    onError.mockClear();
    const cancel2 = bindHeroImageNaturalSize(
      "https://cdn.example/broken.png",
      { onLoad, onError },
      StubImage as never,
    );
    instances[1]!.onerror?.();
    expect(onError).toHaveBeenCalledTimes(1);
    expect(onLoad).not.toHaveBeenCalled();
    expect(heroImageResolutionWarning("BACKGROUND", 0, 0)).toBeNull();

    cancel();
    cancel2();
  });
});
