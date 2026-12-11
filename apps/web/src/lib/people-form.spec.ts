import { describe, expect, it } from "vitest";
import {
  formatPdfBytes,
  formatPersonTitles,
  isPeopleCoachRole,
  maxCareerYear,
  mediaKeyBasename,
  moveListItem,
  moveListItemAt,
  parseOptionalNumber,
  parsePersonTitles,
  personModalityChips,
  reorderPayload,
  resolvePrimaryModalityId,
  togglePersonModalityId,
} from "./people-form";

describe("isPeopleCoachRole", () => {
  it("is true only for COACH", () => {
    expect(isPeopleCoachRole("COACH")).toBe(true);
    expect(isPeopleCoachRole("FIGHTER")).toBe(false);
    expect(isPeopleCoachRole("")).toBe(false);
    expect(isPeopleCoachRole(null)).toBe(false);
  });
});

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

describe("parseOptionalNumber", () => {
  it("maps empty to null and parses finite numbers", () => {
    expect(parseOptionalNumber("")).toBeNull();
    expect(parseOptionalNumber("  ")).toBeNull();
    expect(parseOptionalNumber("12")).toBe(12);
    expect(parseOptionalNumber(" 3.5 ")).toBe(3.5);
    expect(parseOptionalNumber("abc")).toBeNull();
  });
});

describe("mediaKeyBasename", () => {
  it("returns the last path segment", () => {
    expect(mediaKeyBasename("cvs/abc-uuid.pdf")).toBe("abc-uuid.pdf");
    expect(mediaKeyBasename(null)).toBe("");
  });
});

describe("formatPdfBytes", () => {
  it("formats B, KB and MB", () => {
    expect(formatPdfBytes(512)).toBe("512 B");
    expect(formatPdfBytes(1536)).toMatch(/KB/);
    expect(formatPdfBytes(3 * 1024 * 1024)).toMatch(/MB/);
  });
});

describe("moveListItem / reorderPayload", () => {
  const items = [
    { id: "a", sortOrder: 0 },
    { id: "b", sortOrder: 1 },
    { id: "c", sortOrder: 2 },
  ];

  it("swaps neighbours and builds reorder payload", () => {
    const next = moveListItem(items, "b", -1);
    expect(next?.map((i) => i.id)).toEqual(["b", "a", "c"]);
    expect(reorderPayload(next!)).toEqual([
      { id: "b", sortOrder: 0 },
      { id: "a", sortOrder: 1 },
      { id: "c", sortOrder: 2 },
    ]);
  });

  it("returns null at the edges", () => {
    expect(moveListItem(items, "a", -1)).toBeNull();
    expect(moveListItem(items, "c", 1)).toBeNull();
  });

  it("moves by index for drag-and-drop", () => {
    expect(moveListItemAt(items, 0, 2)?.map((i) => i.id)).toEqual(["b", "c", "a"]);
    expect(moveListItemAt(items, 1, 1)).toBeNull();
  });
});

describe("maxCareerYear", () => {
  it("is current year + 1", () => {
    expect(maxCareerYear(new Date("2026-06-01"))).toBe(2027);
  });
});
