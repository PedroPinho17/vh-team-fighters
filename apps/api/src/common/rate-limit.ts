import type Redis from "ioredis";

/**
 * In-memory sliding-window rate limiter (per process) — fallback when Redis is down.
 * Keys whose hits are all older than the window are removed (at most one sweep per window),
 * so a stream of different IPs cannot grow the map forever.
 */
export class SlidingWindowRateLimiter {
  private readonly hits = new Map<string, number[]>();
  private lastSweep = 0;

  constructor(
    private readonly limit: number,
    private readonly windowMs: number,
    private readonly now: () => number = Date.now,
  ) {}

  /** Number of keys currently tracked (for tests and diagnostics). */
  get size(): number {
    return this.hits.size;
  }

  /** Drops every key with no hit inside the window. */
  purgeExpired(now = this.now()): void {
    const cutoff = now - this.windowMs;
    for (const [key, times] of this.hits) {
      if (times.length === 0 || times[times.length - 1]! <= cutoff) this.hits.delete(key);
    }
    this.lastSweep = now;
  }

  /** Returns true if the request is allowed. */
  allow(key: string): boolean {
    const now = this.now();
    if (now - this.lastSweep >= this.windowMs) this.purgeExpired(now);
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
 * Header Better Auth reads for the client IP. Set only by {@link mountAuthIpMiddleware}
 * after Express has resolved `req.ip` from trusted proxy hops — never trust a client value.
 */
export const CLIENT_IP_HEADER = "x-vh-client-ip" as const;

/** Strip IPv4-mapped IPv6 (`::ffff:a.b.c.d` → `a.b.c.d`). */
export function normalizeClientIp(ip: string): string {
  const mapped = /^::ffff:(\d{1,3}(?:\.\d{1,3}){3})$/i.exec(ip);
  return mapped?.[1] ?? ip;
}

/**
 * Prefer Express `req.ip` (respects `trust proxy` / TRUST_PROXY_HOPS).
 * Do not read X-Forwarded-For here — Express already applied the hop count.
 */
export function clientIp(req: {
  ip?: string;
  socket?: { remoteAddress?: string };
}): string {
  const raw = req.ip || req.socket?.remoteAddress || "unknown";
  return normalizeClientIp(raw);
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
  redis: Pick<Redis, "eval">,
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
