import type Redis from "ioredis";

/** In-memory sliding-window rate limiter (per process) — fallback when Redis is down. */
export class SlidingWindowRateLimiter {
  private readonly hits = new Map<string, number[]>();

  constructor(
    private readonly limit: number,
    private readonly windowMs: number,
  ) {}

  /** Returns true if the request is allowed. */
  allow(key: string): boolean {
    const now = Date.now();
    const cutoff = now - this.windowMs;
    const prev = this.hits.get(key) ?? [];
    const recent = prev.filter((t) => t > cutoff);
    if (recent.length >= this.limit) {
      this.hits.set(key, recent);
      return false;
    }
    recent.push(now);
    this.hits.set(key, recent);
    return true;
  }
}

/**
 * Prefer Express `req.ip` (respects `trust proxy`).
 * Do not trust client-supplied X-Forwarded-For for rate limits.
 */
export function clientIp(req: {
  ip?: string;
  socket?: { remoteAddress?: string };
}): string {
  return req.ip || req.socket?.remoteAddress || "unknown";
}

/**
 * Atomic INCR + ensure PEXPIRE so a counter key can never stick without a TTL.
 * Sets expiry when count == 1 or when PTTL < 0 (missing / no expiry).
 */
export const INCR_WITH_TTL_LUA = `
local count = redis.call('INCR', KEYS[1])
local ttl = redis.call('PTTL', KEYS[1])
if count == 1 or ttl < 0 then
  redis.call('PEXPIRE', KEYS[1], ARGV[1])
end
return count
`;

/** Run {@link INCR_WITH_TTL_LUA}; returns the post-increment count. */
export async function redisIncrWithTtl(
  redis: Redis,
  key: string,
  ttlMs: number,
): Promise<number> {
  const result = await redis.eval(INCR_WITH_TTL_LUA, 1, key, String(ttlMs));
  return Number(result);
}

/** Redis fixed-window counter; falls back to memory limiter on error. */
export class RedisRateLimiter {
  private readonly memory: SlidingWindowRateLimiter;

  constructor(
    private readonly redis: Redis | null,
    private readonly limit: number,
    private readonly windowMs: number,
    private readonly prefix: string,
  ) {
    this.memory = new SlidingWindowRateLimiter(limit, windowMs);
  }

  async allow(key: string): Promise<boolean> {
    if (!this.redis) return this.memory.allow(key);
    const redisKey = `${this.prefix}:${key}`;
    try {
      const count = await redisIncrWithTtl(this.redis, redisKey, this.windowMs);
      return count <= this.limit;
    } catch {
      return this.memory.allow(key);
    }
  }
}
