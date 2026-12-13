import { describe, expect, it, vi } from "vitest";
import {
  CLIENT_IP_HEADER,
  INCR_WITH_TTL_LUA,
  SlidingWindowRateLimiter,
  clientIp,
  RedisRateLimiter,
  redisIncrWithTtl,
} from "./rate-limit";

describe("clientIp", () => {
  it("uses req.ip and does not read X-Forwarded-For from headers", () => {
    const req = {
      ip: "203.0.113.10",
      headers: { "x-forwarded-for": "1.2.3.4, 5.6.7.8" },
      socket: { remoteAddress: "10.0.0.1" },
    };
    expect(clientIp(req)).toBe("203.0.113.10");
  });

  it("falls back to socket address when trust proxy leaves ip unset", () => {
    expect(clientIp({ socket: { remoteAddress: "127.0.0.1" } })).toBe("127.0.0.1");
  });

  it("normalises IPv4-mapped IPv6", () => {
    expect(clientIp({ ip: "::ffff:203.0.113.9" })).toBe("203.0.113.9");
  });

  it("exports CLIENT_IP_HEADER for Better Auth", () => {
    expect(CLIENT_IP_HEADER).toBe("x-vh-client-ip");
  });
});

describe("SlidingWindowRateLimiter", () => {
  it("allows up to the limit then blocks", () => {
    const limiter = new SlidingWindowRateLimiter(2, 60_000);
    expect(limiter.allow("a")).toBe(true);
    expect(limiter.allow("a")).toBe(true);
    expect(limiter.allow("a")).toBe(false);
  });

  it("frees the slot once the window has passed", () => {
    let t = 1_000_000;
    const limiter = new SlidingWindowRateLimiter(1, 1_000, () => t);
    expect(limiter.allow("a")).toBe(true);
    expect(limiter.allow("a")).toBe(false);
    t += 1_001;
    expect(limiter.allow("a")).toBe(true);
  });

  it("purges keys with no hit inside the window, at most once per window", () => {
    let t = 1_000_000;
    const limiter = new SlidingWindowRateLimiter(5, 1_000, () => t);
    for (let i = 0; i < 50; i += 1) limiter.allow(`ip-${i}`);
    expect(limiter.size).toBe(50);
    t += 500;
    limiter.allow("recent");
    // Inside the window: nothing expired, no sweep yet.
    expect(limiter.size).toBe(51);
    t += 600;
    limiter.allow("other");
    // 1 100 ms after the first hits: the 50 old keys are gone, the recent ones stay.
    expect(limiter.size).toBe(2);
  });

  it("purgeExpired can be called directly", () => {
    let t = 0;
    const limiter = new SlidingWindowRateLimiter(5, 100, () => t);
    limiter.allow("a");
    t = 50;
    limiter.allow("b");
    limiter.purgeExpired(120);
    expect(limiter.size).toBe(1);
    limiter.purgeExpired(1_000);
    expect(limiter.size).toBe(0);
  });
});

describe("redisIncrWithTtl / atomic Lua", () => {
  it("evals INCR_WITH_TTL_LUA with key + TTL and returns the count", async () => {
    const redis = {
      eval: vi.fn().mockResolvedValue(3),
    };
    await expect(redisIncrWithTtl(redis as never, "rl:x:1.1.1.1", 60_000)).resolves.toBe(3);
    expect(redis.eval).toHaveBeenCalledWith(INCR_WITH_TTL_LUA, 1, "rl:x:1.1.1.1", "60000");
    expect(INCR_WITH_TTL_LUA).toMatch(/INCR/);
    expect(INCR_WITH_TTL_LUA).toMatch(/PTTL/);
    expect(INCR_WITH_TTL_LUA).toMatch(/PEXPIRE/);
    expect(INCR_WITH_TTL_LUA).toMatch(/count == 1 or ttl < 0/);
  });
});

describe("RedisRateLimiter", () => {
  it("falls back to memory when redis is null", async () => {
    const limiter = new RedisRateLimiter(null, 1, 60_000, "t");
    expect(await limiter.allow("ip")).toBe(true);
    expect(await limiter.allow("ip")).toBe(false);
  });

  it("uses atomic eval instead of separate incr/pexpire", async () => {
    const redis = {
      eval: vi.fn().mockResolvedValue(1),
      incr: vi.fn(),
      pexpire: vi.fn(),
    };
    const limiter = new RedisRateLimiter(redis as never, 2, 60_000, "enroll");
    expect(await limiter.allow("1.2.3.4")).toBe(true);
    expect(redis.eval).toHaveBeenCalledWith(INCR_WITH_TTL_LUA, 1, "enroll:1.2.3.4", "60000");
    expect(redis.incr).not.toHaveBeenCalled();
    expect(redis.pexpire).not.toHaveBeenCalled();
  });

  it("falls back to memory when redis throws", async () => {
    const redis = {
      eval: vi.fn().mockRejectedValue(new Error("redis down")),
    };
    const limiter = new RedisRateLimiter(redis as never, 1, 60_000, "t");
    expect(await limiter.allow("ip")).toBe(true);
    expect(await limiter.allow("ip")).toBe(false);
  });
});
