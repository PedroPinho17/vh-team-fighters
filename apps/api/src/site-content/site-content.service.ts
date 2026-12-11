import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Inject,
  Injectable,
  Logger,
  NotFoundException,
} from "@nestjs/common";
import { InjectRepository } from "@nestjs/typeorm";
import { Repository } from "typeorm";
import {
  EmailLayout,
  FaqItem,
  Modality,
  MODULE_FLAG_DEFAULTS,
  PAGE_CONTENT_KEYS,
  PageContent,
  Person,
  SiteHome,
  SiteSettings,
} from "@vh/database";
import { toPublicFounder } from "../history/history-founder";
import { isSuperAdmin, pageEntityRef } from "@vh/shared";
import { ContentTranslationsService } from "../content-translations/content-translations.service";
import { isBrandingKey } from "../media/media-folders";
import { MediaService } from "../media/media.service";
import { RedisService } from "../redis/redis.service";
import { ModulesService } from "../modules/modules.service";
import { stripUndefined } from "../common/strip-undefined";
import { isUniqueViolation } from "../common/db-errors";
import { cacheDel, cacheGet, cacheSet } from "../common/redis-cache";
import {
  PUBLIC_ASSOCIACAO_CACHE_KEY,
  PUBLIC_SITE_CONTENT_CACHE_KEY,
} from "../common/cache-keys";
import {
  HEADER_BRAND_LINE1_DEFAULT,
  HEADER_BRAND_LINE2_DEFAULT,
  HEADER_BRAND_SUPER_ADMIN_ONLY,
  effectiveHeaderBrandLine,
  normalizeHeaderBrandLine,
} from "./header-brand";
import { UpdatePageContentDto, UpdateSiteSettingsDto } from "./site-content.dto";

const CACHE_KEY = PUBLIC_SITE_CONTENT_CACHE_KEY;
const CACHE_TTL = 120;

const ASSOCIATION_LOGO_INVALID =
  "Logótipo da associação inválido — usa uma imagem da pasta branding.";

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
    @InjectRepository(SiteHome)
    private readonly homes: Repository<SiteHome>,
    @InjectRepository(EmailLayout)
    private readonly emailLayouts: Repository<EmailLayout>,
    @InjectRepository(Person)
    private readonly people: Repository<Person>,
    @Inject(MediaService) private readonly media: MediaService,
    @Inject(RedisService) private readonly redis: RedisService,
    @Inject(ModulesService) private readonly modules: ModulesService,
    @Inject(ContentTranslationsService) private readonly translations: ContentTranslationsService,
  ) {}

  private async resolveSettingsFounder(row: SiteSettings | null | undefined) {
    const personId = row?.historyFounderPersonId?.trim();
    if (!personId) return null;
    const person = await this.people.findOneBy({ id: personId });
    return toPublicFounder(person);
  }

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

    const row = settingsRow[0] ?? null;
    const founder = await this.resolveSettingsFounder(row);
    // Never expose the internal FK on the public bundle (unpublished links stay private).
    const { historyFounderPersonId: _founderFk, ...publicSettings } = row ?? ({} as SiteSettings);
    const payload = {
      settings: row
        ? {
            ...publicSettings,
            founder,
          }
        : null,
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

  async updateSettings(dto: UpdateSiteSettingsDto, actorRole?: string | null) {
    const rows = await this.settings.find({ order: { createdAt: "ASC" }, take: 1 });
    const existing = rows[0] ?? null;
    this.assertHeaderBrandEditAllowed(dto, existing, actorRole);

    const patch = stripUndefined(dto) as UpdateSiteSettingsDto;
    if (patch.headerBrandLine1 !== undefined) {
      patch.headerBrandLine1 =
        normalizeHeaderBrandLine(patch.headerBrandLine1) || HEADER_BRAND_LINE1_DEFAULT;
    }
    if (patch.headerBrandLine2 !== undefined) {
      patch.headerBrandLine2 = normalizeHeaderBrandLine(patch.headerBrandLine2);
    }

    if (patch.associationLogoKey !== undefined) {
      const raw = patch.associationLogoKey;
      if (raw == null || (typeof raw === "string" && raw.trim() === "")) {
        patch.associationLogoKey = null;
      } else {
        const key = String(raw).trim();
        if (!isBrandingKey(key)) {
          throw new BadRequestException(ASSOCIATION_LOGO_INVALID);
        }
        await this.media.assertObjectExists(key);
        patch.associationLogoKey = key;
      }
    }

    const previousLogoKey = existing?.associationLogoKey ?? null;

    const saved = existing
      ? await this.settings.save(Object.assign(existing, patch))
      : await this.settings.save(
          this.settings.create({
            clubName: dto.clubName ?? "VH Team Fighters",
            headerBrandLine1: HEADER_BRAND_LINE1_DEFAULT,
            headerBrandLine2: HEADER_BRAND_LINE2_DEFAULT,
            ...patch,
          }),
        );

    if (previousLogoKey && previousLogoKey !== saved.associationLogoKey) {
      const [homeRows, emailLayoutRows] = await Promise.all([
        this.homes.find({ order: { createdAt: "ASC" }, take: 1 }),
        this.emailLayouts.find({ take: 1 }),
      ]);
      const home = homeRows[0];
      const emailLayout = emailLayoutRows[0];
      await this.media.tryDeleteBrandingIfUnreferenced(previousLogoKey, [
        saved.associationLogoKey,
        home?.logoKey,
        home?.faviconKey,
        emailLayout?.logoKey,
      ]);
    }

    // The association page also shows hours / address / Instagram / WhatsApp from these settings.
    await cacheDel(this.redis, this.logger, CACHE_KEY, PUBLIC_ASSOCIACAO_CACHE_KEY);
    await this.translations.enqueueStaleDeeplRefresh("site_settings", saved.id);
    return saved;
  }

  /**
   * Wordmark lines may only change when the actor is SUPER_ADMIN.
   * Omitted fields, or the same value as stored (or the default), are allowed for everyone.
   */
  assertHeaderBrandEditAllowed(
    dto: UpdateSiteSettingsDto,
    existing: SiteSettings | null,
    actorRole?: string | null,
  ): void {
    if (isSuperAdmin(actorRole)) return;

    const prevLine1 = effectiveHeaderBrandLine(
      existing?.headerBrandLine1,
      HEADER_BRAND_LINE1_DEFAULT,
    );
    const prevLine2 = normalizeHeaderBrandLine(
      existing?.headerBrandLine2 ?? HEADER_BRAND_LINE2_DEFAULT,
    );

    const line1Changed =
      dto.headerBrandLine1 !== undefined &&
      (normalizeHeaderBrandLine(dto.headerBrandLine1) || HEADER_BRAND_LINE1_DEFAULT) !== prevLine1;
    const line2Changed =
      dto.headerBrandLine2 !== undefined &&
      normalizeHeaderBrandLine(dto.headerBrandLine2) !== prevLine2;

    if (line1Changed || line2Changed) {
      throw new ForbiddenException(HEADER_BRAND_SUPER_ADMIN_ONLY);
    }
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
