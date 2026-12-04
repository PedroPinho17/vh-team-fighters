import { Inject, Injectable, NotFoundException } from "@nestjs/common";
import { InjectRepository } from "@nestjs/typeorm";
import { Repository } from "typeorm";
import { Event } from "@vh/database";
import { ContentTranslationsService } from "../content-translations/content-translations.service";
import { RedisService } from "../redis/redis.service";
import { stripUndefined } from "../common/strip-undefined";
import { UpsertEventDto } from "./events.dto";

const CACHE_KEY = "public:events";

@Injectable()
export class EventsService {
  constructor(
    @InjectRepository(Event)
    private readonly events: Repository<Event>,
    private readonly redis: RedisService,
    @Inject(ContentTranslationsService) private readonly translations: ContentTranslationsService,
  ) {}

  async listPublic() {
    const cached = await this.redis.getJson(CACHE_KEY);
    if (cached) return cached;
    const events = await this.events.find({
      where: { published: true },
      order: { date: "ASC" },
    });
    await this.redis.setJson(CACHE_KEY, events, 120);
    return events;
  }

  async getPublic(id: string) {
    const event = await this.events.findOneBy({ id, published: true });
    if (!event) throw new NotFoundException();
    return event;
  }

  async listAdmin() {
    return this.events.find({ order: { date: "DESC" } });
  }

  async getAdmin(id: string) {
    const event = await this.events.findOneBy({ id });
    if (!event) throw new NotFoundException();
    return event;
  }

  async create(dto: UpsertEventDto) {
    const event = await this.events.save(
      this.events.create({ ...dto, date: new Date(dto.date) }),
    );
    await this.redis.del(CACHE_KEY);
    return event;
  }

  async update(id: string, dto: UpsertEventDto) {
    const existing = await this.events.findOneBy({ id });
    if (!existing) throw new NotFoundException();
    const event = await this.events.save(
      Object.assign(existing, stripUndefined({ ...dto, date: new Date(dto.date) })),
    );
    await this.redis.del(CACHE_KEY);
    await this.translations.enqueueStaleDeeplRefresh("event", event.id);
    return event;
  }

  async remove(id: string) {
    const existing = await this.events.findOneBy({ id });
    if (!existing) throw new NotFoundException();
    await this.events.remove(existing);
    await this.translations.deleteForEntity("event", id);
    await this.redis.del(CACHE_KEY);
    return { ok: true };
  }
}
