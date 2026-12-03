import { describe, expect, it, vi } from "vitest";
import { Logger } from "@nestjs/common";
import { cacheDel, cacheGet, cacheSet } from "./redis-cache";

describe("redis-cache helpers", () => {
  const logger = { warn: vi.fn() } as unknown as Logger;

  it("cacheGet returns value on success", async () => {
    const redis = { getJson: vi.fn().mockResolvedValue({ a: 1 }) };
    await expect(cacheGet(redis as never, logger, "k")).resolves.toEqual({ a: 1 });
  });

  it("cacheGet falls back to null when Redis throws", async () => {
    const redis = { getJson: vi.fn().mockRejectedValue(new Error("down")) };
    await expect(cacheGet(redis as never, logger, "k")).resolves.toBeNull();
    expect(logger.warn).toHaveBeenCalled();
  });

  it("cacheSet swallows Redis errors", async () => {
    const redis = { setJson: vi.fn().mockRejectedValue(new Error("down")) };
    await expect(cacheSet(redis as never, logger, "k", {}, 10)).resolves.toBeUndefined();
    expect(logger.warn).toHaveBeenCalled();
  });

  it("cacheDel swallows Redis errors", async () => {
    const redis = { del: vi.fn().mockRejectedValue(new Error("down")) };
    await expect(cacheDel(redis as never, logger, "k")).resolves.toBeUndefined();
    expect(logger.warn).toHaveBeenCalled();
  });
});
