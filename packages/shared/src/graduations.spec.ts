import { describe, expect, it } from "vitest";
import {
  DEFAULT_BELT_PRESET,
  HEX_COLOR_PATTERN,
  isGraduationCandidateOutcome,
  isGraduationSessionStatus,
  isHexColor,
  nextRankId,
} from "./graduations";

describe("graduations shared helpers", () => {
  it("validates session status, outcome and hex colours", () => {
    expect(isGraduationSessionStatus("DRAFT")).toBe(true);
    expect(isGraduationSessionStatus("DONE")).toBe(false);
    expect(isGraduationCandidateOutcome("PASSED")).toBe(true);
    expect(isGraduationCandidateOutcome("SKIP")).toBe(false);
    expect(isHexColor("#F8FAFC")).toBe(true);
    expect(isHexColor("#fff")).toBe(false);
    expect(HEX_COLOR_PATTERN.test("#18181B")).toBe(true);
  });

  it("ships an ordered default belt preset with valid colours", () => {
    expect(DEFAULT_BELT_PRESET).toHaveLength(8);
    expect(DEFAULT_BELT_PRESET[0]?.name).toBe("Branco");
    expect(DEFAULT_BELT_PRESET.at(-1)?.name).toBe("Preto");
    for (const belt of DEFAULT_BELT_PRESET) {
      expect(isHexColor(belt.colorHex)).toBe(true);
    }
  });

  it("computes the next rank for ungraded, middle and top athletes", () => {
    const ranks = [
      { id: "r1", sortOrder: 0 },
      { id: "r2", sortOrder: 1 },
      { id: "r3", sortOrder: 2 },
    ];
    expect(nextRankId(ranks, null)).toEqual({ targetRankId: "r1", alreadyTopRank: false });
    expect(nextRankId(ranks, "r1")).toEqual({ targetRankId: "r2", alreadyTopRank: false });
    expect(nextRankId(ranks, "r3")).toEqual({ targetRankId: "r3", alreadyTopRank: true });
    expect(nextRankId([], null)).toEqual({ targetRankId: null, alreadyTopRank: false });
  });
});
