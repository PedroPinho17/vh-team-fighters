import { describe, expect, it, vi } from "vitest";
import { nextSortOrder, resolveNextSortOrder } from "./next-sort-order";

describe("resolveNextSortOrder", () => {
  it("starts at 1 when the list is empty", () => {
    expect(resolveNextSortOrder(undefined, null)).toBe(1);
    expect(resolveNextSortOrder(null, undefined)).toBe(1);
  });

  it("appends after the existing max", () => {
    expect(resolveNextSortOrder(undefined, 0)).toBe(1);
    expect(resolveNextSortOrder(undefined, 4)).toBe(5);
  });

  it("respects an explicit value including 0", () => {
    expect(resolveNextSortOrder(0, 9)).toBe(0);
    expect(resolveNextSortOrder(3, null)).toBe(3);
  });
});

describe("nextSortOrder", () => {
  function mockRepo(max: string | number | null) {
    const getRawOne = vi.fn().mockResolvedValue({ max });
    const select = vi.fn().mockReturnValue({ getRawOne });
    const createQueryBuilder = vi.fn().mockReturnValue({ select });
    return { createQueryBuilder, select, getRawOne };
  }

  it("returns 1 when MAX is null (empty table)", async () => {
    const repo = mockRepo(null);
    await expect(nextSortOrder(repo as never, "sortOrder")).resolves.toBe(1);
    expect(repo.createQueryBuilder).toHaveBeenCalledWith("e");
    expect(repo.select).toHaveBeenCalledWith("MAX(e.sortOrder)", "max");
  });

  it("returns max + 1 when rows exist", async () => {
    const repo = mockRepo("7");
    await expect(nextSortOrder(repo as never, "order")).resolves.toBe(8);
  });
});
