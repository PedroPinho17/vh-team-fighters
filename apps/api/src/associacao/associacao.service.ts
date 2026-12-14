import { Inject, Injectable, Logger, NotFoundException } from "@nestjs/common";
import { InjectRepository } from "@nestjs/typeorm";
import { Repository } from "typeorm";
import { AssociationPost, SiteSettings } from "@vh/database";
import { ContentTranslationsService } from "../content-translations/content-translations.service";
import { RedisService } from "../redis/redis.service";
import { nextSortOrder } from "../common/next-sort-order";
import { stripUndefined } from "../common/strip-undefined";
import { cacheDel, cacheGet, cacheSet } from "../common/redis-cache";
import { PUBLIC_ASSOCIACAO_CACHE_KEY } from "../common/cache-keys";
import { UpsertAssociationPostDto } from "./associacao.dto";
import { PublicPushService } from "../push/public-push.service";

const CACHE_KEY = PUBLIC_ASSOCIACAO_CACHE_KEY;
const CACHE_TTL = 120;

@Injectable()
export class AssociacaoService {
  private readonly logger = new Logger(AssociacaoService.name);

  constructor(
    @InjectRepository(AssociationPost)
    private readonly posts: Repository<AssociationPost>,
    @InjectRepository(SiteSettings)
    private readonly settings: Repository<SiteSettings>,
    @Inject(RedisService) private readonly redis: RedisService,
    @Inject(ContentTranslationsService) private readonly translations: ContentTranslationsService,
    @Inject(PublicPushService) private readonly publicPush: PublicPushService,
  ) {}

  async getPublic() {
    const cached = await cacheGet<unknown>(this.redis, this.logger, CACHE_KEY);
    if (cached) return cached;

    const [settingsRows, posts] = await Promise.all([
      this.settings.find({ order: { createdAt: "ASC" }, take: 1 }),
      this.posts.find({
        where: { published: true },
        order: { order: "ASC", eventDate: "ASC", title: "ASC" },
      }),
    ]);
    const settings = settingsRows[0];
    const payload = {
      association: settings
        ? {
            hours: settings.associationHours,
            address: settings.associationAddress,
            instagram: settings.associationInstagram,
            whatsapp: settings.associationWhatsapp,
            clubName: settings.clubName,
            logoKey: settings.associationLogoKey ?? null,
          }
        : null,
      posts,
    };
    await cacheSet(this.redis, this.logger, CACHE_KEY, payload, CACHE_TTL);
    return payload;
  }

  listAdmin() {
    return this.posts.find({ order: { order: "ASC", createdAt: "DESC" } });
  }

  async getAdmin(id: string) {
    const post = await this.posts.findOneBy({ id });
    if (!post) throw new NotFoundException("Publicação não encontrada");
    return post;
  }

  async create(dto: UpsertAssociationPostDto) {
    const order = dto.order ?? (await nextSortOrder(this.posts, "order"));
    const saved = await this.posts.save(
      this.posts.create({
        ...dto,
        order,
        eventDate: dto.eventDate ? new Date(dto.eventDate) : null,
      }),
    );
    await this.invalidate();
    if (saved.published) await this.publicPush.announce("association", saved.id);
    return saved;
  }

  async update(id: string, dto: UpsertAssociationPostDto) {
    const existing = await this.posts.findOneBy({ id });
    if (!existing) throw new NotFoundException("Publicação não encontrada");
    const data = stripUndefined(dto);
    if (data.eventDate !== undefined) {
      (data as { eventDate: Date | null }).eventDate = data.eventDate
        ? new Date(data.eventDate)
        : null;
    }
    const saved = await this.posts.save(Object.assign(existing, data));
    await this.invalidate();
    await this.translations.enqueueStaleDeeplRefresh("association_post", saved.id);
    // Announced once ever (first time it is published); see PublicPushProcessor.
    if (saved.published) await this.publicPush.announce("association", saved.id);
    return saved;
  }

  async remove(id: string) {
    const existing = await this.posts.findOneBy({ id });
    if (!existing) throw new NotFoundException("Publicação não encontrada");
    await this.posts.remove(existing);
    await this.translations.deleteForEntity("association_post", id);
    await this.invalidate();
    return { ok: true };
  }

  private async invalidate() {
    await cacheDel(this.redis, this.logger, CACHE_KEY);
  }
}
