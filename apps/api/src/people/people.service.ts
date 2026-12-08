import { Inject, Injectable, NotFoundException } from "@nestjs/common";
import { InjectRepository } from "@nestjs/typeorm";
import { Repository } from "typeorm";
import { Person, PersonRole } from "@vh/database";
import { ContentTranslationsService } from "../content-translations/content-translations.service";
import { RedisService } from "../redis/redis.service";
import { nextSortOrder } from "../common/next-sort-order";
import { stripUndefined } from "../common/strip-undefined";
import { UpsertPersonDto } from "./people.dto";

@Injectable()
export class PeopleService {
  constructor(
    @InjectRepository(Person)
    private readonly people: Repository<Person>,
    private readonly redis: RedisService,
    @Inject(ContentTranslationsService) private readonly translations: ContentTranslationsService,
  ) {}

  private cacheKey(role?: string) {
    return `public:people:${role ?? "all"}`;
  }

  async listPublic(role?: PersonRole) {
    const key = this.cacheKey(role);
    const cached = await this.redis.getJson(key);
    if (cached) return cached;
    const people = await this.people.find({
      where: { published: true, ...(role ? { role } : {}) },
      order: { sortOrder: "ASC", name: "ASC" },
    });
    await this.redis.setJson(key, people, 120);
    return people;
  }

  async listAdmin() {
    return this.people.find({
      order: { role: "ASC", sortOrder: "ASC" },
    });
  }

  async get(id: string) {
    const person = await this.people.findOneBy({ id });
    if (!person) throw new NotFoundException();
    return person;
  }

  async create(dto: UpsertPersonDto) {
    const sortOrder = dto.sortOrder ?? (await nextSortOrder(this.people, "sortOrder"));
    const person = await this.people.save(this.people.create({ ...dto, sortOrder }));
    await this.invalidate();
    return person;
  }

  async update(id: string, dto: UpsertPersonDto) {
    const existing = await this.people.findOneBy({ id });
    if (!existing) throw new NotFoundException();
    const person = await this.people.save(Object.assign(existing, stripUndefined(dto)));
    await this.invalidate();
    await this.translations.enqueueStaleDeeplRefresh("person", person.id);
    return person;
  }

  async remove(id: string) {
    const existing = await this.people.findOneBy({ id });
    if (!existing) throw new NotFoundException();
    await this.people.remove(existing);
    await this.translations.deleteForEntity("person", id);
    await this.invalidate();
    return { ok: true };
  }

  private async invalidate() {
    await this.redis.del(
      this.cacheKey(),
      this.cacheKey("FIGHTER"),
      this.cacheKey("COACH"),
    );
  }
}
