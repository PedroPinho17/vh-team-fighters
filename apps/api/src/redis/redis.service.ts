import { Injectable, OnModuleDestroy } from "@nestjs/common";
import Redis from "ioredis";

/**
 * Cache / rate-limit client. Fails fast when Redis is unavailable instead of
 * queueing commands forever, so callers can fall back (see ModulesService).
 * BullMQ uses its own connection (BullModule.forRoot) and is not affected.
 */
export const REDIS_CLIENT_OPTIONS = {
  maxRetriesPerRequest: 1,
  connectTimeout: 2_000,
  commandTimeout: 1_000,
} as const;

@Injectable()
export class RedisService implements OnModuleDestroy {
  readonly client: Redis;

  constructor() {
    this.client = new Redis(
      process.env.REDIS_URL ?? "redis://127.0.0.1:6379",
      REDIS_CLIENT_OPTIONS,
    );
  }

  async getJson<T>(key: string): Promise<T | null> {
    const raw = await this.client.get(key);
    if (!raw) return null;
    return JSON.parse(raw) as T;
  }

  async setJson(key: string, value: unknown, ttlSeconds = 60): Promise<void> {
    await this.client.set(key, JSON.stringify(value), "EX", ttlSeconds);
  }

  async del(...keys: string[]): Promise<void> {
    if (keys.length) await this.client.del(...keys);
  }

  async onModuleDestroy() {
    await this.client.quit();
  }
}
