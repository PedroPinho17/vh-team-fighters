import { describe, expect, it } from "vitest";
import {
  credentialMetaLine,
  fighterTimeline,
  fighterTimelineView,
  fillCopy,
  isLongFighterBio,
  showTimelineYear,
  displayPersonModalities,
  firstBioSentence,
  hasCoachCareer,
  homePersonSnippet,
  localizePersonModalities,
  modalitiesWithPeople,
  peopleEmptyFiltered,
  peopleFilterHref,
  peopleLayoutMode,
  peopleRosterClass,
  publicPersonCvUrl,
  sortCareerCredentials,
  sortCareerMilestones,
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

describe("coach career helpers", () => {
  it("detects when Percurso should render", () => {
    expect(hasCoachCareer({ id: "1", name: "A", bio: "" })).toBe(false);
    expect(hasCoachCareer({ id: "1", name: "A", bio: "", yearsExperience: 0 })).toBe(true);
    expect(hasCoachCareer({ id: "1", name: "A", bio: "", hasCv: true })).toBe(true);
    expect(
      hasCoachCareer({
        id: "1",
        name: "A",
        bio: "",
        milestones: [{ id: "m", year: 2020, title: "X" }],
      }),
    ).toBe(true);
    expect(
      hasCoachCareer({
        id: "1",
        name: "A",
        bio: "",
        role: "FIGHTER",
        yearsExperience: 10,
        hasCv: true,
        milestones: [{ id: "m", year: 2020, title: "X" }],
      }),
    ).toBe(false);
  });

  it("sorts milestones and credentials", () => {
    expect(
      sortCareerMilestones([
        { id: "1", year: 2010, title: "A", sortOrder: 1 },
        { id: "2", year: 2020, title: "B", sortOrder: 5 },
        { id: "3", year: 2020, title: "C", sortOrder: 1 },
      ]).map((m) => m.id),
    ).toEqual(["3", "1", "2"]);
    expect(
      sortCareerCredentials([
        { id: "b", title: "B", sortOrder: 2 },
        { id: "a", title: "A", sortOrder: 0 },
      ]).map((c) => c.id),
    ).toEqual(["a", "b"]);
  });

  it("milestones follow the manual order even against the year, with the year only as tie-break", () => {
    const list = [
      { id: "old", year: 2005, title: "Antigo", sortOrder: 0 },
      { id: "new", year: 2024, title: "Recente", sortOrder: 1 },
      { id: "mid-a", year: 2015, title: "A", sortOrder: 2 },
      { id: "mid-b", year: 2018, title: "B", sortOrder: 2 },
    ];
    expect(sortCareerMilestones(list).map((m) => m.id)).toEqual(["old", "new", "mid-b", "mid-a"]);
    // All the same sortOrder (legacy data): newest year first, as before.
    const legacy = list.map((m) => ({ ...m, sortOrder: 0 }));
    expect(sortCareerMilestones(legacy).map((m) => m.id)).toEqual(["new", "mid-b", "mid-a", "old"]);
    // Missing sortOrder counts as 0 and the input is not mutated.
    expect(sortCareerMilestones([{ id: "x", year: 1, title: "x" }]).map((m) => m.id)).toEqual(["x"]);
    expect(list[0].id).toBe("old");
  });

  it("formats credential meta and CV urls", () => {
    expect(credentialMetaLine({ id: "1", title: "T" })).toBe("");
    expect(credentialMetaLine({ id: "1", title: "T", issuer: "FPB" })).toBe("FPB");
    expect(credentialMetaLine({ id: "1", title: "T", year: 2012 })).toBe("2012");
    expect(credentialMetaLine({ id: "1", title: "T", issuer: "FPB", year: 2012 })).toBe(
      "FPB · 2012",
    );
    expect(publicPersonCvUrl("abc")).toBe("/api/public/people/abc/cv");
    expect(publicPersonCvUrl("abc", "http://api.test/")).toBe(
      "http://api.test/api/public/people/abc/cv",
    );
  });
});

describe("athlete Percurso helpers", () => {
  const m = (id: string, year: number) => ({ id, year, title: id });

  it("fighterTimeline: oldest year first, manual order kept inside one year", () => {
    const rows = [m("c", 2024), m("b2", 2021), m("b1", 2021), m("a", 2019)];
    expect(fighterTimeline(rows).map((r) => r.id)).toEqual(["a", "b2", "b1", "c"]);
    expect(rows.map((r) => r.id)).toEqual(["c", "b2", "b1", "a"]);
    expect(fighterTimeline(undefined)).toEqual([]);
    expect(fighterTimeline(null)).toEqual([]);
  });

  it("fighterTimelineView: up to 5 milestones are never collapsed", () => {
    const five = [2016, 2017, 2018, 2019, 2020].map((y) => m(String(y), y));
    expect(fighterTimelineView(five, false)).toMatchObject({
      collapsible: false,
      hiddenCount: 0,
      firstYear: 2016,
      total: 5,
    });
    expect(fighterTimelineView(five, false).shown).toHaveLength(5);
    expect(fighterTimelineView([], false)).toMatchObject({ firstYear: null, total: 0, shown: [] });
  });

  it("fighterTimelineView: 9 milestones collapse to the 4 most recent", () => {
    const nine = [2016, 2017, 2018, 2019, 2021, 2023, 2024, 2025, 2025].map((y, i) =>
      m(`m${i}`, y),
    );
    const collapsed = fighterTimelineView(nine, false);
    expect(collapsed).toMatchObject({ collapsible: true, hiddenCount: 5, firstYear: 2016, total: 9 });
    expect(collapsed.shown.map((r) => r.id)).toEqual(["m5", "m6", "m7", "m8"]);
    const expanded = fighterTimelineView(nine, true);
    expect(expanded).toMatchObject({ collapsible: true, hiddenCount: 0 });
    expect(expanded.shown).toHaveLength(9);
  });

  it("showTimelineYear hides the label of a consecutive milestone in the same year", () => {
    const shown = [m("a", 2024), m("b", 2025), m("c", 2025), m("d", 2026)];
    expect(shown.map((_, i) => showTimelineYear(shown, i))).toEqual([true, true, false, true]);
  });

  it("isLongFighterBio: more than 320 characters", () => {
    expect(isLongFighterBio("a".repeat(320))).toBe(false);
    expect(isLongFighterBio("a".repeat(321))).toBe(true);
    expect(isLongFighterBio(`  ${"a".repeat(320)}  `)).toBe(false);
    expect(isLongFighterBio(null)).toBe(false);
  });

  it("fillCopy replaces known placeholders and keeps unknown ones", () => {
    expect(fillCopy("Ver {n} marcos anteriores · desde {year}", { n: 5, year: 2016 })).toBe(
      "Ver 5 marcos anteriores · desde 2016",
    );
    expect(fillCopy("Os {k} mais recentes de {n}", { k: 4 })).toBe("Os 4 mais recentes de {n}");
  });
});
