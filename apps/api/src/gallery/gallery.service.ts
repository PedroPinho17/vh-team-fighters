import { Inject, Injectable, NotFoundException } from "@nestjs/common";
import { InjectRepository } from "@nestjs/typeorm";
import { Repository } from "typeorm";
import { GalleryItem } from "@vh/database";
import { ContentTranslationsService } from "../content-translations/content-translations.service";
import { RedisService } from "../redis/redis.service";
import { nextSortOrder } from "../common/next-sort-order";
import { stripUndefined } from "../common/strip-undefined";
import { UpsertGalleryDto } from "./gallery.dto";

const CACHE_KEY = "public:gallery";

@Injectable()
export class GalleryService {
  constructor(
    @InjectRepository(GalleryItem)
    private readonly items: Repository<GalleryItem>,
    private readonly redis: RedisService,
    @Inject(ContentTranslationsService) private readonly translations: ContentTranslationsService,
  ) {}

  async listPublic() {
    const cached = await this.redis.getJson(CACHE_KEY);
    if (cached) return cached;
    const items = await this.items.find({
      where: { published: true },
      order: { sortOrder: "ASC" },
    });
    await this.redis.setJson(CACHE_KEY, items, 120);
    return items;
  }

  async listAdmin() {
    return this.items.find({ order: { sortOrder: "ASC" } });
  }

  async getAdmin(id: string) {
    const item = await this.items.findOneBy({ id });
    if (!item) throw new NotFoundException();
    return item;
  }

  async create(dto: UpsertGalleryDto) {
    const sortOrder = dto.sortOrder ?? (await nextSortOrder(this.items, "sortOrder"));
    const item = await this.items.save(this.items.create({ ...dto, sortOrder }));
    await this.redis.del(CACHE_KEY);
    return item;
  }

  async update(id: string, dto: UpsertGalleryDto) {
    const existing = await this.items.findOneBy({ id });
    if (!existing) throw new NotFoundException();
    const item = await this.items.save(Object.assign(existing, stripUndefined(dto)));
    await this.redis.del(CACHE_KEY);
    await this.translations.enqueueStaleDeeplRefresh("gallery_item", item.id);
    return item;
  }

  async remove(id: string) {
    const existing = await this.items.findOneBy({ id });
    if (!existing) throw new NotFoundException();
    await this.items.remove(existing);
    await this.translations.deleteForEntity("gallery_item", id);
    await this.redis.del(CACHE_KEY);
    return { ok: true };
  }
}
