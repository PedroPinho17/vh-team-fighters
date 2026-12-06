import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  consumePasswordResetEmailAttempt,
  passwordResetEmailAllowed,
} from "./password-reset-throttle";

const { redisIncr } = vi.hoisted(() => ({ redisIncr: vi.fn() }));

vi.mock("ioredis", () => ({
  default: class Redis {
    on() {
      return this;
    }
    incr(key: string) {
      return redisIncr(key);
    }
  },
}));

function memoryRedis() {
  const counts = new Map<string, number>();
  return {
    expire: vi.fn(async () => 1),
    incr: vi.fn(async (key: string) => {
      const next = (counts.get(key) ?? 0) + 1;
      counts.set(key, next);
      return next;
    }),
  };
}

describe("passwordResetEmailAllowed", () => {
  it("allows 3 attempts per email in 15 minutes and starts the TTL on the first hit", async () => {
    const redis = memoryRedis();
    const limit = { max: 3, windowSeconds: 900 };
    expect(await passwordResetEmailAllowed(redis, "Ana@VH.pt", limit)).toBe(true);
    expect(await passwordResetEmailAllowed(redis, "ana@vh.pt", limit)).toBe(true);
    expect(await passwordResetEmailAllowed(redis, "ana@vh.pt", limit)).toBe(true);
    expect(await passwordResetEmailAllowed(redis, "ana@vh.pt", limit)).toBe(false);
    expect(redis.expire).toHaveBeenCalledTimes(1);
    expect(redis.expire).toHaveBeenCalledWith("auth:pwd-reset:ana@vh.pt", 900);
    expect(await passwordResetEmailAllowed(redis, "outra@vh.pt", limit)).toBe(true);
  });
});

describe("consumePasswordResetEmailAttempt", () => {
  beforeEach(() => {
    redisIncr.mockReset();
  });

  it("fails open when Redis cannot count, so the response stays generic", async () => {
    redisIncr.mockRejectedValue(new Error("redis down"));
    await expect(consumePasswordResetEmailAttempt("ana@vh.pt")).resolves.toBe(true);
  });
});
