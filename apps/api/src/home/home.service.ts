import { Injectable, NotFoundException } from "@nestjs/common";
import { InjectRepository } from "@nestjs/typeorm";
import { Repository } from "typeorm";
import { SiteHome } from "@vh/database";
import { RedisService } from "../redis/redis.service";
import { stripUndefined } from "../common/strip-undefined";
import { PUBLIC_HOME_CACHE_KEY } from "../common/cache-keys";
import { UpdateHomeDto } from "./home.dto";

@Injectable()
export class HomeService {
  constructor(
    @InjectRepository(SiteHome)
    private readonly homes: Repository<SiteHome>,
    private readonly redis: RedisService,
  ) {}

  async getPublic() {
    const cached = await this.redis.getJson(PUBLIC_HOME_CACHE_KEY);
    if (cached) return cached;
    const home = await this.homes.find({ order: { createdAt: "ASC" }, take: 1 });
    if (!home[0]) throw new NotFoundException("Homepage not configured");
    await this.redis.setJson(PUBLIC_HOME_CACHE_KEY, home[0], 120);
    return home[0];
  }

  async getAdmin() {
    const home = await this.homes.find({ order: { createdAt: "ASC" }, take: 1 });
    return home[0] ?? null;
  }

  /** Drop Redis snapshot so the next public read loads fresh logo/favicon/hero keys. */
  async invalidatePublicCache() {
    await this.redis.del(PUBLIC_HOME_CACHE_KEY);
  }

  async update(dto: UpdateHomeDto) {
    const existing = await this.homes.find({ order: { createdAt: "ASC" }, take: 1 });
    const home = existing[0]
      ? await this.homes.save(Object.assign(existing[0], stripUndefined(dto)))
      : await this.homes.save(this.homes.create(dto));
    await this.invalidatePublicCache();
    return home;
  }
}
