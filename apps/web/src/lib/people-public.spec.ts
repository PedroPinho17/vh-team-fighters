import { describe, expect, it } from "vitest";
import {
  displayPersonModalities,
  modalitiesWithPeople,
  peopleFilterHref,
} from "./people-public";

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
