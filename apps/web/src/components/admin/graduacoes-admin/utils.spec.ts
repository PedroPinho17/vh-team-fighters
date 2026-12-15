import { describe, expect, it } from "vitest";
import type { RankRef } from "@/lib/graduacoes-admin";
import type { ResultsRow, SessionDetail } from "./types";
import {
  athletesQuery,
  rankFormErrors,
  reorderedRankIds,
  resultsFormFromSession,
  resultsRequestRows,
} from "./utils";

const rank = (id: string, sortOrder: number) => ({ id, name: id, colorHex: "#FFFFFF", sortOrder }) as RankRef;

describe("athletesQuery", () => {
  it("always sends the modality and adds the search and the rank filter", () => {
    expect(athletesQuery("m1", "  ", "all").toString()).toBe("modalityId=m1");
    expect(athletesQuery("m1", " Ana ", "none").toString()).toBe("modalityId=m1&search=Ana&rankId=none");
    expect(athletesQuery("m1", "", "r2").toString()).toBe("modalityId=m1&rankId=r2");
  });
});

describe("results form", () => {
  it("starts from each candidate, awarding the target rank by default", () => {
    const detail = {
      candidates: [
        { memberId: "a", outcome: "PENDING", awardedRank: null, targetRank: { id: "t" }, notes: null },
        { memberId: "b", outcome: "PASSED", awardedRank: { id: "w" }, targetRank: { id: "t" }, notes: "ok" },
        { memberId: "c", outcome: "ABSENT", awardedRank: null, targetRank: null, notes: null },
      ],
    } as unknown as SessionDetail;
    expect(resultsFormFromSession(detail)).toEqual([
      { memberId: "a", outcome: "PENDING", awardedRankId: "t", notes: "" },
      { memberId: "b", outcome: "PASSED", awardedRankId: "w", notes: "ok" },
      { memberId: "c", outcome: "ABSENT", awardedRankId: "", notes: "" },
    ]);
  });

  it("sends a rank only for those who passed and empty notes as null", () => {
    const rows: ResultsRow[] = [
      { memberId: "a", outcome: "PASSED", awardedRankId: "r", notes: " bem " },
      { memberId: "b", outcome: "PASSED", awardedRankId: "", notes: "" },
      { memberId: "c", outcome: "FAILED", awardedRankId: "r", notes: "  " },
    ];
    expect(resultsRequestRows(rows)).toEqual([
      { memberId: "a", outcome: "PASSED", awardedRankId: "r", notes: "bem" },
      { memberId: "b", outcome: "PASSED", awardedRankId: null, notes: null },
      { memberId: "c", outcome: "FAILED", awardedRankId: null, notes: null },
    ]);
  });
});

describe("rankFormErrors", () => {
  it("asks for a name and a 6-digit colour", () => {
    expect(rankFormErrors({ name: "Branco", colorHex: "#F8FAFC" })).toEqual({});
    expect(Object.keys(rankFormErrors({ name: " ", colorHex: "red" }))).toEqual(["name", "colorHex"]);
  });
});

describe("reorderedRankIds", () => {
  const ranks = [rank("c", 2), rank("a", 0), rank("b", 1)];

  it("swaps a rank with its neighbour in sort order", () => {
    expect(reorderedRankIds(ranks, ranks[2]!, -1)).toEqual(["b", "a", "c"]);
    expect(reorderedRankIds(ranks, ranks[2]!, 1)).toEqual(["a", "c", "b"]);
  });

  it("returns null at the ends", () => {
    expect(reorderedRankIds(ranks, ranks[1]!, -1)).toBeNull();
    expect(reorderedRankIds(ranks, ranks[0]!, 1)).toBeNull();
  });
});
