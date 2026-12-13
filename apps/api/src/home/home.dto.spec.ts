import "reflect-metadata";
import { describe, expect, it } from "vitest";
import { plainToInstance } from "class-transformer";
import { validate } from "class-validator";
import { HeroImageMode } from "@vh/database";
import { HOME_SECTION_KEYS } from "@vh/shared";
import { UpdateHomeDto } from "./home.dto";

const base = {
  heroTitle: "VH Team Fighters",
  heroSubtitle: "Treina connosco",
  bodyText: "Corpo",
  ctaPrimaryLabel: "Inscrever",
  ctaPrimaryHref: "/inscricao",
};

const allVisible = Object.fromEntries(HOME_SECTION_KEYS.map((k) => [k, true]));

async function errorsFor(extra: Record<string, unknown>) {
  return validate(plainToInstance(UpdateHomeDto, { ...base, ...extra }));
}

async function failingProps(extra: Record<string, unknown>) {
  return (await errorsFor(extra)).map((e) => e.property);
}

describe("UpdateHomeDto", () => {
  it("accepts a minimal valid payload", async () => {
    expect(await errorsFor({})).toHaveLength(0);
  });

  it("accepts a full valid payload with order, visibility and the new copy fields", async () => {
    expect(
      await errorsFor({
        clubIntro: "Intro do clube",
        quickInfoCtaLabel: "Ver horários",
        sectionOrder: [...HOME_SECTION_KEYS].reverse(),
        sectionVisibility: { ...allVisible, faq: false },
      }),
    ).toHaveLength(0);
  });

  it("accepts a partial sectionVisibility and null clubIntro/quickInfoCtaLabel", async () => {
    expect(
      await errorsFor({
        clubIntro: null,
        quickInfoCtaLabel: null,
        sectionVisibility: { faq: false },
      }),
    ).toHaveLength(0);
  });

  describe("sectionOrder", () => {
    it("rejects an unknown key", async () => {
      expect(await failingProps({ sectionOrder: ["club", "bogus"] })).toContain("sectionOrder");
    });

    it("rejects duplicates", async () => {
      expect(await failingProps({ sectionOrder: ["club", "club"] })).toContain("sectionOrder");
    });

    it("rejects more entries than there are sections", async () => {
      expect(
        await failingProps({ sectionOrder: [...HOME_SECTION_KEYS, "club"] }),
      ).toContain("sectionOrder");
    });

    it("rejects a non-array", async () => {
      expect(await failingProps({ sectionOrder: "club" })).toContain("sectionOrder");
    });
  });

  describe("sectionVisibility", () => {
    it("rejects null", async () => {
      expect(await failingProps({ sectionVisibility: null })).toContain("sectionVisibility");
    });

    it("rejects an unknown key", async () => {
      expect(await failingProps({ sectionVisibility: { club: true, bogus: true } })).toContain(
        "sectionVisibility",
      );
    });

    it("rejects a non-boolean value", async () => {
      expect(await failingProps({ sectionVisibility: { club: "yes" } })).toContain(
        "sectionVisibility",
      );
      expect(await failingProps({ sectionVisibility: { club: 1 } })).toContain(
        "sectionVisibility",
      );
    });

    it("rejects arrays", async () => {
      expect(await failingProps({ sectionVisibility: [true] })).toContain("sectionVisibility");
    });
  });

  describe("text length limits", () => {
    it("accepts clubIntro at 2000 characters and rejects 2001", async () => {
      expect(await failingProps({ clubIntro: "a".repeat(2000) })).not.toContain("clubIntro");
      expect(await failingProps({ clubIntro: "a".repeat(2001) })).toContain("clubIntro");
    });

    it("accepts quickInfoCtaLabel at 80 characters and rejects 81", async () => {
      expect(await failingProps({ quickInfoCtaLabel: "a".repeat(80) })).not.toContain(
        "quickInfoCtaLabel",
      );
      expect(await failingProps({ quickInfoCtaLabel: "a".repeat(81) })).toContain(
        "quickInfoCtaLabel",
      );
    });
  });

  describe("club pillars and heading", () => {
    const validPillars = {
      clubHeading: "O clube",
      clubLinkLabel: "Conhece a nossa história",
      clubPillar1Icon: "crosshair",
      clubPillar1Title: "Técnica",
      clubPillar1Text: "Fundamentos sólidos.",
      clubPillar2Icon: "sparkles",
      clubPillar2Title: "Condição física",
      clubPillar2Text: "Força e resistência.",
      clubPillar3Icon: "shield",
      clubPillar3Title: "Mentalidade",
      clubPillar3Text: "Disciplina e foco.",
    };

    it("accepts a full valid club pillars payload", async () => {
      expect(await errorsFor(validPillars)).toHaveLength(0);
    });

    it("accepts null pillars and heading (UI_COPY fallback)", async () => {
      expect(
        await errorsFor({
          clubHeading: null,
          clubLinkLabel: null,
          clubPillar1Icon: null,
          clubPillar1Title: null,
          clubPillar1Text: null,
          clubPillar2Icon: null,
          clubPillar2Title: null,
          clubPillar2Text: null,
          clubPillar3Icon: null,
          clubPillar3Title: null,
          clubPillar3Text: null,
        }),
      ).toHaveLength(0);
    });

    it("rejects titles and texts that are too long", async () => {
      expect(await failingProps({ clubPillar1Title: "a".repeat(41) })).toContain(
        "clubPillar1Title",
      );
      expect(await failingProps({ clubPillar1Text: "a".repeat(181) })).toContain(
        "clubPillar1Text",
      );
      expect(await failingProps({ clubHeading: "a".repeat(41) })).toContain("clubHeading");
      expect(await failingProps({ clubLinkLabel: "a".repeat(81) })).toContain("clubLinkLabel");
    });

    it("rejects blank or whitespace-only title and text", async () => {
      expect(await failingProps({ clubPillar1Title: "   " })).toContain("clubPillar1Title");
      expect(await failingProps({ clubPillar2Text: "" })).toContain("clubPillar2Text");
      expect(await failingProps({ clubHeading: "  " })).toContain("clubHeading");
      expect(await failingProps({ clubLinkLabel: "" })).toContain("clubLinkLabel");
    });

    it("rejects icons outside the allowlist", async () => {
      expect(await failingProps({ clubPillar1Icon: "sword" })).toContain("clubPillar1Icon");
      expect(await failingProps({ clubPillar2Icon: "<svg>" })).toContain("clubPillar2Icon");
      expect(await failingProps({ clubPillar3Icon: "  " })).toContain("clubPillar3Icon");
    });

    it("trims title and text before accepting", async () => {
      const errors = await errorsFor({
        ...validPillars,
        clubPillar1Title: "  Técnica  ",
        clubPillar1Text: "  Fundamentos.  ",
      });
      expect(errors).toHaveLength(0);
      const instance = plainToInstance(UpdateHomeDto, {
        ...base,
        ...validPillars,
        clubPillar1Title: "  Técnica  ",
        clubPillar1Text: "  Fundamentos.  ",
      });
      expect(instance.clubPillar1Title).toBe("Técnica");
      expect(instance.clubPillar1Text).toBe("Fundamentos.");
    });
  });

  describe("heroImagePosition", () => {
    it("accepts keywords, corners, percent pairs, null and empty", async () => {
      for (const value of ["center", "top", "top left", "50% 20%", "0% 100%", null, ""]) {
        expect(await failingProps({ heroImagePosition: value })).not.toContain("heroImagePosition");
      }
    });

    it("rejects invalid positions", async () => {
      for (const value of ["middle", "101% 50%", "-1% 0%", "50%", "leftish", "50% 50% 50%"]) {
        expect(await failingProps({ heroImagePosition: value })).toContain("heroImagePosition");
      }
    });
  });

  describe("heroImageMode", () => {
    it("accepts BACKGROUND and FEATURE", async () => {
      expect(await failingProps({ heroImageMode: HeroImageMode.BACKGROUND })).not.toContain(
        "heroImageMode",
      );
      expect(await failingProps({ heroImageMode: HeroImageMode.FEATURE })).not.toContain(
        "heroImageMode",
      );
      expect(await failingProps({ heroImageMode: "BACKGROUND" })).not.toContain("heroImageMode");
      expect(await failingProps({ heroImageMode: "FEATURE" })).not.toContain("heroImageMode");
    });

    it("rejects invalid modes", async () => {
      for (const value of ["background", "COVER", "SIDE", "", null, 1]) {
        expect(await failingProps({ heroImageMode: value })).toContain("heroImageMode");
      }
    });

    it("allows omitting heroImageMode (keeps the stored value on update)", async () => {
      expect(await failingProps({})).not.toContain("heroImageMode");
      expect(await errorsFor({})).toHaveLength(0);
    });
  });

  describe("button links", () => {
    it("accepts site paths and http(s) URLs", async () => {
      expect(
        await errorsFor({ ctaPrimaryHref: "/contactos", ctaSecondaryHref: "https://clube.pt/horarios" }),
      ).toHaveLength(0);
    });

    it("lets the secondary link be blank or null (button hidden)", async () => {
      expect(await errorsFor({ ctaSecondaryHref: "" })).toHaveLength(0);
      expect(await errorsFor({ ctaSecondaryHref: null })).toHaveLength(0);
    });

    it.each(["javascript:alert(1)", "data:text/html,x", "//evil.example", "contactos", "", "/a b"])(
      "rejects %j as the primary link with a pt-PT message",
      async (href) => {
        const errors = await errorsFor({ ctaPrimaryHref: href });
        expect(errors.map((e) => e.property)).toContain("ctaPrimaryHref");
        const messages = errors.flatMap((e) => Object.values(e.constraints ?? {}));
        expect(messages.join(" ")).toMatch(/botão principal/);
      },
    );

    it("rejects an unsafe secondary link", async () => {
      const errors = await errorsFor({ ctaSecondaryHref: "javascript:alert(1)" });
      expect(errors.map((e) => e.property)).toEqual(["ctaSecondaryHref"]);
      expect(Object.values(errors[0]!.constraints ?? {}).join(" ")).toMatch(/botão secundário/);
    });
  });
});
