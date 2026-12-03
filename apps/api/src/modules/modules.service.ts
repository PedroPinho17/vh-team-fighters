import { Injectable, NotFoundException } from "@nestjs/common";
import { InjectRepository } from "@nestjs/typeorm";
import { Repository } from "typeorm";
import {
  MODULE_FLAG_DEFAULTS,
  MODULE_FLAG_KEYS,
  ModuleFlag,
  type ModuleFlagKey,
} from "@vh/database";
import { RedisService } from "../redis/redis.service";

const CACHE_KEY_PUBLIC = "public:modules";
const CACHE_KEY_ADMIN = "admin:modules";
const CACHE_TTL = 60;

@Injectable()
export class ModulesService {
  constructor(
    @InjectRepository(ModuleFlag)
    private readonly flags: Repository<ModuleFlag>,
    private readonly redis: RedisService,
  ) {}

  async listPublicEnabledMap(): Promise<Record<string, boolean>> {
    const cached = await this.redis.getJson<Record<string, boolean>>(CACHE_KEY_PUBLIC);
    if (cached) return cached;

    await this.ensureDefaults();
    const rows = await this.flags.find();
    const map: Record<string, boolean> = {};
    for (const key of MODULE_FLAG_KEYS) {
      map[key] = rows.find((r) => r.key === key)?.enabled ?? MODULE_FLAG_DEFAULTS[key];
    }
    await this.redis.setJson(CACHE_KEY_PUBLIC, map, CACHE_TTL);
    return map;
  }

  async listAdmin(): Promise<ModuleFlag[]> {
    const cached = await this.redis.getJson<ModuleFlag[]>(CACHE_KEY_ADMIN);
    if (cached) return cached;

    await this.ensureDefaults();
    const rows = await this.flags.find({ order: { key: "ASC" } });
    await this.redis.setJson(CACHE_KEY_ADMIN, rows, CACHE_TTL);
    return rows;
  }

  async isEnabled(key: ModuleFlagKey): Promise<boolean> {
    const map = await this.listPublicEnabledMap();
    return Boolean(map[key]);
  }

  async setEnabled(key: string, enabled: boolean, updatedBy: string): Promise<ModuleFlag> {
    if (!(MODULE_FLAG_KEYS as readonly string[]).includes(key)) {
      throw new NotFoundException(`Módulo desconhecido: ${key}`);
    }
    await this.ensureDefaults();
    let row = await this.flags.findOneBy({ key });
    if (!row) {
      row = this.flags.create({ key, enabled, updatedBy });
    } else {
      row.enabled = enabled;
      row.updatedBy = updatedBy;
    }
    const saved = await this.flags.save(row);
    await this.invalidateCache();
    return saved;
  }

  async invalidateCache(): Promise<void> {
    await this.redis.del(CACHE_KEY_PUBLIC, CACHE_KEY_ADMIN);
  }

  private async ensureDefaults(): Promise<void> {
    for (const key of MODULE_FLAG_KEYS) {
      const existing = await this.flags.findOneBy({ key });
      if (!existing) {
        await this.flags.save(
          this.flags.create({
            key,
            enabled: MODULE_FLAG_DEFAULTS[key],
            updatedBy: null,
          }),
        );
      }
    }
  }
}
