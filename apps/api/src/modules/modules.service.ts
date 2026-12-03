import { Inject, Injectable, Logger, NotFoundException, OnModuleInit } from "@nestjs/common";
import { InjectRepository } from "@nestjs/typeorm";
import { Repository } from "typeorm";
import {
  MODULE_FLAG_DEFAULTS,
  MODULE_FLAG_KEYS,
  ModuleFlag,
  type ModuleFlagKey,
} from "@vh/database";
import { RedisService } from "../redis/redis.service";
import {
  allPublicChatContextCacheKeys,
  PUBLIC_SITE_CONTENT_CACHE_KEY,
} from "../common/cache-keys";

export const CACHE_KEY_PUBLIC = "public:modules";
export const CACHE_KEY_ADMIN = "admin:modules";
const CACHE_TTL = 60;

export function isModuleFlagKey(key: string): key is ModuleFlagKey {
  return (MODULE_FLAG_KEYS as readonly string[]).includes(key);
}

/**
 * Feature flags. PostgreSQL is the source of truth; Redis is only a cache.
 * Every Redis call is best-effort: if Redis is down or slow, reads fall back to the
 * database and writes still succeed, so module checks never hang on the cache.
 */
@Injectable()
export class ModulesService implements OnModuleInit {
  private readonly logger = new Logger(ModulesService.name);

  constructor(
    @InjectRepository(ModuleFlag)
    private readonly flags: Repository<ModuleFlag>,
    @Inject(RedisService) private readonly redis: RedisService,
  ) {}

  /**
   * The migration inserts the defaults; this only backfills keys added to
   * MODULE_FLAG_KEYS later. One INSERT … ON CONFLICT DO NOTHING at startup,
   * safe with several API instances starting at once.
   */
  async onModuleInit(): Promise<void> {
    try {
      await this.flags
        .createQueryBuilder()
        .insert()
        .into(ModuleFlag)
        .values(MODULE_FLAG_KEYS.map((key) => ({ key, enabled: MODULE_FLAG_DEFAULTS[key] })))
        .orIgnore()
        .execute();
    } catch (error) {
      this.logger.warn(`Could not backfill module flag defaults: ${String(error)}`);
    }
  }

  async listPublicEnabledMap(): Promise<Record<ModuleFlagKey, boolean>> {
    const cached = await this.cacheGet<Record<ModuleFlagKey, boolean>>(CACHE_KEY_PUBLIC);
    if (cached) return cached;

    const rows = await this.flags.find();
    const map = {} as Record<ModuleFlagKey, boolean>;
    for (const key of MODULE_FLAG_KEYS) {
      // A missing row falls back to the code default (no write on the request path).
      map[key] = rows.find((r) => r.key === key)?.enabled ?? MODULE_FLAG_DEFAULTS[key];
    }
    await this.cacheSet(CACHE_KEY_PUBLIC, map);
    return map;
  }

  async listAdmin(): Promise<ModuleFlag[]> {
    const cached = await this.cacheGet<ModuleFlag[]>(CACHE_KEY_ADMIN);
    if (cached) return cached;

    const rows = await this.flags.find({ order: { key: "ASC" } });
    await this.cacheSet(CACHE_KEY_ADMIN, rows);
    return rows;
  }

  async isEnabled(key: ModuleFlagKey): Promise<boolean> {
    const map = await this.listPublicEnabledMap();
    return Boolean(map[key]);
  }

  async setEnabled(key: string, enabled: boolean, updatedBy: string): Promise<ModuleFlag> {
    if (!isModuleFlagKey(key)) {
      throw new NotFoundException(`Módulo desconhecido: ${key}`);
    }
    const row =
      (await this.flags.findOneBy({ key })) ?? this.flags.create({ key, enabled, updatedBy });
    row.enabled = enabled;
    row.updatedBy = updatedBy;
    const saved = await this.flags.save(row);
    await this.invalidateCache();
    return saved;
  }

  async invalidateCache(): Promise<void> {
    try {
      // Site-content FAQ visibility + every flag-scoped public-chat context snapshot.
      await this.redis.del(
        CACHE_KEY_PUBLIC,
        CACHE_KEY_ADMIN,
        PUBLIC_SITE_CONTENT_CACHE_KEY,
        ...allPublicChatContextCacheKeys(),
      );
    } catch (error) {
      // Stale entries expire within CACHE_TTL; the database already has the new value.
      this.logger.warn(`Module cache invalidation failed: ${String(error)}`);
    }
  }

  private async cacheGet<T>(key: string): Promise<T | null> {
    try {
      return await this.redis.getJson<T>(key);
    } catch (error) {
      this.logger.warn(`Module cache read failed (${key}), using database: ${String(error)}`);
      return null;
    }
  }

  private async cacheSet(key: string, value: unknown): Promise<void> {
    try {
      await this.redis.setJson(key, value, CACHE_TTL);
    } catch (error) {
      this.logger.warn(`Module cache write failed (${key}): ${String(error)}`);
    }
  }
}
