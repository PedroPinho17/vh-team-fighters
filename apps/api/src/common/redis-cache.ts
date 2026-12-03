import { Logger } from "@nestjs/common";
import { RedisService } from "../redis/redis.service";

/** Best-effort Redis helpers: on failure, fall through to Postgres. */
export async function cacheGet<T>(
  redis: RedisService,
  logger: Logger,
  key: string,
): Promise<T | null> {
  try {
    return await redis.getJson<T>(key);
  } catch (error) {
    logger.warn(`Cache read failed (${key}), using database: ${String(error)}`);
    return null;
  }
}

export async function cacheSet(
  redis: RedisService,
  logger: Logger,
  key: string,
  value: unknown,
  ttlSeconds: number,
): Promise<void> {
  try {
    await redis.setJson(key, value, ttlSeconds);
  } catch (error) {
    logger.warn(`Cache write failed (${key}): ${String(error)}`);
  }
}

export async function cacheDel(
  redis: RedisService,
  logger: Logger,
  ...keys: string[]
): Promise<void> {
  try {
    await redis.del(...keys);
  } catch (error) {
    logger.warn(`Cache invalidation failed: ${String(error)}`);
  }
}
