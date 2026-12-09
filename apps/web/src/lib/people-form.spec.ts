import { describe, expect, it } from "vitest";
import {
  formatPersonTitles,
  parsePersonTitles,
  personModalityChips,
  resolvePrimaryModalityId,
  togglePersonModalityId,
} from "./people-form";

describe("parsePersonTitles", () => {
  it("splits only on line breaks, never on commas", () => {
    expect(parsePersonTitles("Campeã nacional, 2024")).toEqual(["Campeã nacional, 2024"]);
    expect(parsePersonTitles("Campeã nacional, 2024\nOpen de Lisboa")).toEqual([
      "Campeã nacional, 2024",
      "Open de Lisboa",
    ]);
    expect(parsePersonTitles("  A  \n\n  B  \n")).toEqual(["A", "B"]);
  });
});

describe("formatPersonTitles", () => {
  it("joins with newlines for the admin textarea", () => {
    expect(formatPersonTitles(["A", "B"])).toBe("A\nB");
    expect(formatPersonTitles(null)).toBe("");
  });
});

describe("togglePersonModalityId", () => {
  it("adds and removes without duplicates", () => {
    expect(togglePersonModalityId([], "a")).toEqual(["a"]);
    expect(togglePersonModalityId(["a"], "b")).toEqual(["a", "b"]);
    expect(togglePersonModalityId(["a", "b"], "a")).toEqual(["b"]);
  });
});

describe("resolvePrimaryModalityId", () => {
  it("clears when none are selected", () => {
    expect(resolvePrimaryModalityId([], "a")).toBe("");
  });

  it("auto-sets when only one is selected", () => {
    expect(resolvePrimaryModalityId(["m2"], "")).toBe("m2");
    expect(resolvePrimaryModalityId(["m2"], "m1")).toBe("m2");
  });

  it("keeps the current principal when still selected", () => {
    expect(resolvePrimaryModalityId(["m1", "m2"], "m2")).toBe("m2");
  });

  it("clears when the principal left the selection", () => {
    expect(resolvePrimaryModalityId(["m1", "m3"], "m2")).toBe("");
  });
});

describe("personModalityChips", () => {
  const catalog = [
    { id: "m1", name: "Boxe", slug: "boxe" },
    { id: "m2", name: "Kick", slug: "kick" },
  ];

  it("prefers API modalities already ordered with principal first", () => {
    expect(
      personModalityChips(
        {
          modalities: [
            { id: "m2", name: "Kick", slug: "kick" },
            { id: "m1", name: "Boxe", slug: "boxe" },
          ],
        },
        catalog,
      ),
    ).toEqual([
      { id: "m2", name: "Kick", slug: "kick" },
      { id: "m1", name: "Boxe", slug: "boxe" },
    ]);
  });

  it("falls back to modalityIds with principal first", () => {
    expect(
      personModalityChips(
        { modalityIds: ["m1", "m2"], primaryModalityId: "m2" },
        catalog,
      ).map((m) => m.id),
    ).toEqual(["m2", "m1"]);
  });
});
