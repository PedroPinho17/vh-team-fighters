import { Injectable, NotFoundException } from "@nestjs/common";
import { InjectRepository } from "@nestjs/typeorm";
import { Repository } from "typeorm";
import { SiteHome } from "@vh/database";
import { RedisService } from "../redis/redis.service";
import { stripUndefined } from "../common/strip-undefined";
import { UpdateHomeDto } from "./home.dto";

const CACHE_KEY = "public:home";

@Injectable()
export class HomeService {
  constructor(
    @InjectRepository(SiteHome)
    private readonly homes: Repository<SiteHome>,
    private readonly redis: RedisService,
  ) {}

  async getPublic() {
    const cached = await this.redis.getJson(CACHE_KEY);
    if (cached) return cached;
    const home = await this.homes.find({ order: { createdAt: "ASC" }, take: 1 });
    if (!home[0]) throw new NotFoundException("Homepage not configured");
    await this.redis.setJson(CACHE_KEY, home[0], 120);
    return home[0];
  }

  async getAdmin() {
    const home = await this.homes.find({ order: { createdAt: "ASC" }, take: 1 });
    return home[0] ?? null;
  }

  async update(dto: UpdateHomeDto) {
    const existing = await this.homes.find({ order: { createdAt: "ASC" }, take: 1 });
    const home = existing[0]
      ? await this.homes.save(Object.assign(existing[0], stripUndefined(dto)))
      : await this.homes.save(this.homes.create(dto));
    await this.redis.del(CACHE_KEY);
    return home;
  }
}
