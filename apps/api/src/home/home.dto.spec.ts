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
});
