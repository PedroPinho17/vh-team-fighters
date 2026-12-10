import { describe, expect, it } from "vitest";
import {
  countPersonTitles,
  displayPersonModalities,
  firstBioSentence,
  homePersonSnippet,
  localizePersonModalities,
  modalitiesWithPeople,
  peopleEmptyFiltered,
  peopleFilterHref,
  peopleLayoutMode,
  peopleRosterClass,
  stripMarkdownLite,
  withLocalizedModalities,
} from "./people-public";

describe("homePersonSnippet", () => {
  it("prefers the first title", () => {
    expect(
      homePersonSnippet({
        titles: ["Campeã nacional", "Outra"],
        bio: "Bio com • bullets",
      }),
    ).toBe("Campeã nacional");
  });

  it("cleans bullet dumps from the bio", () => {
    expect(
      homePersonSnippet({
        bio: "Primeira linha • Segunda conquista • Terceira",
      }),
    ).toBe("Primeira linha");
  });
});

describe("firstBioSentence", () => {
  it("strips markdown and returns the first sentence", () => {
    expect(stripMarkdownLite("**Olá** mundo")).toBe("Olá mundo");
    expect(firstBioSentence("Primeira frase. Segunda frase.")).toBe("Primeira frase.");
    expect(firstBioSentence("**Bold** start. More.")).toBe("Bold start.");
  });

  it("keeps the whole cleaned text when there is no terminator", () => {
    expect(firstBioSentence("Sem ponto final")).toBe("Sem ponto final");
  });
});

describe("countPersonTitles", () => {
  it("sums titles across the roster", () => {
    expect(
      countPersonTitles([
        { titles: ["A", "B"] },
        { titles: ["C"] },
        { titles: [] },
        {},
      ]),
    ).toBe(3);
  });
});

describe("displayPersonModalities", () => {
  it("uses API modalities when present", () => {
    expect(
      displayPersonModalities({
        id: "1",
        name: "Ana",
        bio: "",
        modalities: [{ id: "m1", name: "Boxe", slug: "boxe" }],
      }),
    ).toEqual([{ id: "m1", name: "Boxe", slug: "boxe" }]);
  });

  it("falls back to legacy modalityName", () => {
    expect(
      displayPersonModalities({
        id: "1",
        name: "Ana",
        bio: "",
        modalityId: "m1",
        modalityName: "Boxe",
      }),
    ).toEqual([{ id: "m1", name: "Boxe", slug: "" }]);
  });
});

describe("modalitiesWithPeople", () => {
  const catalog = [
    { id: "m1", name: "Boxe", slug: "boxe" },
    { id: "m2", name: "Kick", slug: "kick" },
    { id: "m3", name: "BJJ", slug: "bjj" },
  ];

  it("returns only modalities that appear on people", () => {
    expect(
      modalitiesWithPeople(
        [
          {
            id: "p1",
            name: "A",
            bio: "",
            modalities: [
              { id: "m1", name: "Boxe", slug: "boxe" },
              { id: "m2", name: "Kick", slug: "kick" },
            ],
          },
        ],
        catalog,
      ).map((m) => m.slug),
    ).toEqual(["boxe", "kick"]);
  });
});

describe("peopleFilterHref", () => {
  it("keeps lang and sets modality", () => {
    expect(peopleFilterHref("/coaches", { lang: "en", modality: "boxe" })).toBe(
      "/coaches?lang=en&modality=boxe",
    );
  });

  it("clears modality while keeping lang", () => {
    expect(peopleFilterHref("/lutadores", { lang: "pt" })).toBe("/lutadores?lang=pt");
  });
});

describe("peopleLayoutMode / peopleRosterClass", () => {
  it("picks featured, pair or grid from the count", () => {
    expect(peopleLayoutMode(1)).toBe("featured");
    expect(peopleLayoutMode(2)).toBe("pair");
    expect(peopleLayoutMode(3)).toBe("grid");
    expect(peopleLayoutMode(6)).toBe("grid");
  });

  it("centres the featured and pair wrappers; grids are full-width responsive", () => {
    expect(peopleRosterClass(1)).toContain("max-w-[880px]");
    expect(peopleRosterClass(2)).toContain("max-w-3xl");
    expect(peopleRosterClass(2)).toContain("sm:grid-cols-2");
    expect(peopleRosterClass(3)).toContain("lg:grid-cols-3");
    expect(peopleRosterClass(3)).not.toContain("max-w-3xl");
  });
});

describe("peopleEmptyFiltered", () => {
  it("fills the modality name", () => {
    expect(peopleEmptyFiltered("Ainda não há treinadores de {modality}.", "MMA")).toBe(
      "Ainda não há treinadores de MMA.",
    );
  });
});

describe("localizePersonModalities", () => {
  const catalog = [
    { id: "m1", name: "Boxing", slug: "boxe" },
    { id: "m2", name: "Kickboxing", slug: "kick" },
  ];

  it("replaces API (pt) names with the localized catalog name", () => {
    expect(
      localizePersonModalities(
        {
          id: "1",
          name: "Ana",
          bio: "",
          modalities: [
            { id: "m1", name: "Boxe", slug: "boxe" },
            { id: "m2", name: "Kick", slug: "kick" },
          ],
        },
        catalog,
      ),
    ).toEqual([
      { id: "m1", name: "Boxing", slug: "boxe" },
      { id: "m2", name: "Kickboxing", slug: "kick" },
    ]);
  });

  it("falls back to the person name when the catalog has no match", () => {
    expect(
      localizePersonModalities(
        {
          id: "1",
          name: "Ana",
          bio: "",
          modalities: [{ id: "mx", name: "MMA", slug: "mma" }],
        },
        catalog,
      ),
    ).toEqual([{ id: "mx", name: "MMA", slug: "mma" }]);
  });

  it("withLocalizedModalities updates every person", () => {
    const out = withLocalizedModalities(
      [
        {
          id: "1",
          name: "Ana",
          bio: "",
          modalities: [{ id: "m1", name: "Boxe", slug: "boxe" }],
        },
      ],
      catalog,
    );
    expect(out[0].modalities?.[0].name).toBe("Boxing");
  });
});
