import {
  ConflictException,
  Inject,
  Injectable,
  Logger,
  NotFoundException,
} from "@nestjs/common";
import { InjectRepository } from "@nestjs/typeorm";
import { Repository } from "typeorm";
import {
  FaqItem,
  Modality,
  MODULE_FLAG_DEFAULTS,
  PAGE_CONTENT_KEYS,
  PageContent,
  SiteSettings,
} from "@vh/database";
import { pageEntityRef } from "@vh/shared";
import { ContentTranslationsService } from "../content-translations/content-translations.service";
import { RedisService } from "../redis/redis.service";
import { ModulesService } from "../modules/modules.service";
import { stripUndefined } from "../common/strip-undefined";
import { isUniqueViolation } from "../common/db-errors";
import { cacheDel, cacheGet, cacheSet } from "../common/redis-cache";
import {
  PUBLIC_ASSOCIACAO_CACHE_KEY,
  PUBLIC_SITE_CONTENT_CACHE_KEY,
} from "../common/cache-keys";
import { UpdatePageContentDto, UpdateSiteSettingsDto } from "./site-content.dto";

const CACHE_KEY = PUBLIC_SITE_CONTENT_CACHE_KEY;
const CACHE_TTL = 120;

@Injectable()
export class SiteContentService {
  private readonly logger = new Logger(SiteContentService.name);

  constructor(
    @InjectRepository(SiteSettings)
    private readonly settings: Repository<SiteSettings>,
    @InjectRepository(PageContent)
    private readonly pages: Repository<PageContent>,
    @InjectRepository(Modality)
    private readonly modalities: Repository<Modality>,
    @InjectRepository(FaqItem)
    private readonly faq: Repository<FaqItem>,
    @Inject(RedisService) private readonly redis: RedisService,
    @Inject(ModulesService) private readonly modules: ModulesService,
    @Inject(ContentTranslationsService) private readonly translations: ContentTranslationsService,
  ) {}

  async getPublicBundle() {
    const cached = await cacheGet<unknown>(this.redis, this.logger, CACHE_KEY);
    if (cached) return cached;

    const [settingsRow, pages, modalities, faqEnabled] = await Promise.all([
      this.settings.find({ order: { createdAt: "ASC" }, take: 1 }),
      this.pages.find({ order: { key: "ASC" } }),
      this.modalities.find({
        where: { published: true },
        order: { order: "ASC", name: "ASC" },
      }),
      this.modules.isEnabled("faq").catch(() => MODULE_FLAG_DEFAULTS.faq),
    ]);

    const pagesMap: Record<string, PageContent> = {};
    for (const page of pages) pagesMap[page.key] = page;

    let faq: FaqItem[] = [];
    if (faqEnabled) {
      faq = await this.faq.find({
        where: { published: true },
        order: { order: "ASC", question: "ASC" },
      });
    }

    const payload = {
      settings: settingsRow[0] ?? null,
      pages: pagesMap,
      modalities,
      faq,
    };
    await cacheSet(this.redis, this.logger, CACHE_KEY, payload, CACHE_TTL);
    return payload;
  }

  async getSettingsAdmin() {
    const rows = await this.settings.find({ order: { createdAt: "ASC" }, take: 1 });
    return rows[0] ?? null;
  }

  async updateSettings(dto: UpdateSiteSettingsDto) {
    const rows = await this.settings.find({ order: { createdAt: "ASC" }, take: 1 });
    const saved = rows[0]
      ? await this.settings.save(Object.assign(rows[0], stripUndefined(dto)))
      : await this.settings.save(
          this.settings.create({
            clubName: dto.clubName ?? "VH Team Fighters",
            ...stripUndefined(dto),
          }),
        );
    // The association page also shows hours / address / Instagram / WhatsApp from these settings.
    await cacheDel(this.redis, this.logger, CACHE_KEY, PUBLIC_ASSOCIACAO_CACHE_KEY);
    await this.translations.enqueueStaleDeeplRefresh("site_settings", saved.id);
    return saved;
  }

  async listPagesAdmin() {
    return this.pages.find({ order: { key: "ASC" } });
  }

  async getPageAdmin(key: string) {
    const page = await this.pages.findOneBy({ key });
    if (!page) throw new NotFoundException("Página não encontrada");
    return page;
  }

  async upsertPage(key: string, dto: UpdatePageContentDto) {
    if (!(PAGE_CONTENT_KEYS as readonly string[]).includes(key)) {
      throw new NotFoundException(`Página desconhecida: ${key}`);
    }
    const existing = await this.pages.findOneBy({ key });
    try {
      const saved = existing
        ? await this.pages.save(Object.assign(existing, stripUndefined(dto)))
        : await this.pages.save(
            this.pages.create({
              key,
              title: dto.title ?? key,
              ...stripUndefined(dto),
            }),
          );
      await this.invalidatePublic();
      const ref = pageEntityRef(saved);
      await this.translations.enqueueStaleDeeplRefresh(ref.entityType, ref.entityId);
      return saved;
    } catch (error) {
      if (isUniqueViolation(error)) {
        throw new ConflictException("Já existe conteúdo com esta chave.");
      }
      throw error;
    }
  }

  async invalidatePublic() {
    await cacheDel(this.redis, this.logger, CACHE_KEY);
  }
}
