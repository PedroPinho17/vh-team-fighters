import { beforeEach, describe, expect, it, vi } from "vitest";
import { INCR_WITH_TTL_LUA } from "../common/rate-limit";
import {
  consumePasswordResetEmailAttempt,
  passwordResetEmailAllowed,
} from "./password-reset-throttle";

const { redisEval } = vi.hoisted(() => ({ redisEval: vi.fn() }));

vi.mock("ioredis", () => ({
  default: class Redis {
    on() {
      return this;
    }
    eval(...args: unknown[]) {
      return redisEval(...args);
    }
  },
}));

/** In-memory stand-in for INCR_WITH_TTL_LUA: count and TTL change in the same call. */
function memoryRedis() {
  const counts = new Map<string, number>();
  const ttls = new Map<string, number>();
  const evalFn = vi.fn(async (_script: string, _keys: number, key: string, ttlMs: string) => {
    const next = (counts.get(key) ?? 0) + 1;
    counts.set(key, next);
    if (next === 1 || !ttls.has(key)) ttls.set(key, Number(ttlMs));
    return next;
  });
  return { eval: evalFn, ttls };
}

describe("passwordResetEmailAllowed", () => {
  it("allows 3 attempts per email in 15 minutes, with the TTL set atomically", async () => {
    const redis = memoryRedis();
    const limit = { max: 3, windowSeconds: 900 };
    expect(await passwordResetEmailAllowed(redis as never, "Ana@VH.pt", limit)).toBe(true);
    expect(await passwordResetEmailAllowed(redis as never, "ana@vh.pt", limit)).toBe(true);
    expect(await passwordResetEmailAllowed(redis as never, "ana@vh.pt", limit)).toBe(true);
    expect(await passwordResetEmailAllowed(redis as never, "ana@vh.pt", limit)).toBe(false);
    expect(redis.eval).toHaveBeenCalledWith(INCR_WITH_TTL_LUA, 1, "auth:pwd-reset:ana@vh.pt", "900000");
    expect(redis.ttls.get("auth:pwd-reset:ana@vh.pt")).toBe(900_000);
    expect(await passwordResetEmailAllowed(redis as never, "outra@vh.pt", limit)).toBe(true);
  });

  it("never uses a separate INCR and EXPIRE (a key could be left without a TTL)", async () => {
    const redis = { eval: vi.fn(async () => 1), incr: vi.fn(), expire: vi.fn() };
    await passwordResetEmailAllowed(redis as never, "ana@vh.pt", { max: 3, windowSeconds: 900 });
    expect(redis.eval).toHaveBeenCalledTimes(1);
    expect(redis.incr).not.toHaveBeenCalled();
    expect(redis.expire).not.toHaveBeenCalled();
  });

  it("does not count an empty email", async () => {
    const redis = memoryRedis();
    expect(await passwordResetEmailAllowed(redis as never, "   ")).toBe(true);
    expect(redis.eval).not.toHaveBeenCalled();
  });
});

describe("consumePasswordResetEmailAttempt", () => {
  beforeEach(() => {
    redisEval.mockReset();
  });

  it("fails open when Redis cannot count, so the response stays generic", async () => {
    redisEval.mockRejectedValue(new Error("redis down"));
    await expect(consumePasswordResetEmailAttempt("ana@vh.pt")).resolves.toBe(true);
  });
});
