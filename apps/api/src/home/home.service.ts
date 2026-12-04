import { Inject, Injectable, Logger, NotFoundException } from "@nestjs/common";
import { InjectRepository } from "@nestjs/typeorm";
import { Repository } from "typeorm";
import { SiteHome } from "@vh/database";
import { ContentTranslationsService } from "../content-translations/content-translations.service";
import { RedisService } from "../redis/redis.service";
import { stripUndefined } from "../common/strip-undefined";
import { PUBLIC_HOME_CACHE_KEY } from "../common/cache-keys";
import { cacheDel, cacheGet, cacheSet } from "../common/redis-cache";
import { UpdateHomeDto } from "./home.dto";

@Injectable()
export class HomeService {
  private readonly logger = new Logger(HomeService.name);

  constructor(
    @InjectRepository(SiteHome)
    private readonly homes: Repository<SiteHome>,
    private readonly redis: RedisService,
    @Inject(ContentTranslationsService) private readonly translations: ContentTranslationsService,
  ) {}

  async getPublic() {
    const cached = await cacheGet<SiteHome>(this.redis, this.logger, PUBLIC_HOME_CACHE_KEY);
    if (cached) return cached;
    const home = await this.homes.find({ order: { createdAt: "ASC" }, take: 1 });
    if (!home[0]) throw new NotFoundException("Homepage not configured");
    await cacheSet(this.redis, this.logger, PUBLIC_HOME_CACHE_KEY, home[0], 120);
    return home[0];
  }

  async getAdmin() {
    const home = await this.homes.find({ order: { createdAt: "ASC" }, take: 1 });
    return home[0] ?? null;
  }

  /**
   * Drop the Redis snapshot so the next public read loads fresh logo/favicon/hero keys.
   * Best effort: a Redis outage is logged and never fails a save that already reached Postgres.
   */
  async invalidatePublicCache() {
    await cacheDel(this.redis, this.logger, PUBLIC_HOME_CACHE_KEY);
  }

  async update(dto: UpdateHomeDto) {
    const existing = await this.homes.find({ order: { createdAt: "ASC" }, take: 1 });
    const home = existing[0]
      ? await this.homes.save(Object.assign(existing[0], stripUndefined(dto)))
      : await this.homes.save(this.homes.create(dto));
    await this.invalidatePublicCache();
    await this.translations.enqueueStaleDeeplRefresh("site_home", home.id);
    return home;
  }
}
