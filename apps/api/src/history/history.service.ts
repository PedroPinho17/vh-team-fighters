import {
  BadRequestException,
  Inject,
  Injectable,
  Logger,
  NotFoundException,
} from "@nestjs/common";
import { InjectDataSource, InjectRepository } from "@nestjs/typeorm";
import { DataSource, In, Repository } from "typeorm";
import { HistoryMilestone, PageContent, Person, SiteSettings } from "@vh/database";
import { ContentTranslationsService } from "../content-translations/content-translations.service";
import { RedisService } from "../redis/redis.service";
import { stripUndefined } from "../common/strip-undefined";
import {
  PUBLIC_HISTORY_CACHE_KEY,
  PUBLIC_SITE_CONTENT_CACHE_KEY,
} from "../common/cache-keys";
import { cacheDel, cacheGet, cacheSet } from "../common/redis-cache";
import {
  ReorderHistoryDto,
  UpdateHistoryMetaDto,
  UpsertHistoryMilestoneDto,
} from "./history.dto";
import {
  founderDisplayName,
  HISTORY_FOUNDER_NOT_COACH,
  isCoachPerson,
  toPublicFounder,
  type ResolvedHistoryFounder,
} from "./history-founder";
import { getBrandConfig } from "@vh/shared";

const PAGE_KEY = "historia";

/**
 * «Quem lidera o clube» as the site needs it. Field names follow SiteSettings so the
 * content overlay translates them as `site_settings` (by `id`); presidentName never is.
 * The founder card uses the top-level `founder` (published coach) and `foundedYear`.
 */
export type PublicHistoryLeadership = {
  id: string;
  leadershipTitle: string | null;
  leadershipIntro: string | null;
  presidentName: string | null;
  presidentRoleLabel: string | null;
  presidentQuote: string | null;
  presidentPhotoKey: string | null;
  /** True only when the founder card is on and a published coach is linked. */
  showFounder: boolean;
  founderBlurb: string | null;
};

export type PublicHistoryPayload = {
  page: PageContent | null;
  foundedYear: number | null;
  /** Resolved founder when published; otherwise null (use founderName text only). */
  founder: ResolvedHistoryFounder | null;
  /** Display name: resolved founder or legacy historyFounderName. */
  founderName: string | null;
  milestones: HistoryMilestone[];
  /** Null when the section is off or has no card to show. */
  leadership: PublicHistoryLeadership | null;
};

const PAGE_FIELDS = ["title", "intro", "bodyMarkdown", "seoTitle", "seoDescription"] as const;

const LEADERSHIP_FIELDS = [
  "leadershipEnabled",
  "leadershipTitle",
  "leadershipIntro",
  "presidentName",
  "presidentRoleLabel",
  "presidentQuote",
  "presidentPhotoKey",
  "leadershipShowFounder",
  "founderBlurb",
] as const;

/** Leadership copy that goes to translation (presidentName is a proper name). */
const LEADERSHIP_TRANSLATED_FIELDS = [
  "leadershipTitle",
  "leadershipIntro",
  "presidentRoleLabel",
  "presidentQuote",
  "founderBlurb",
] as const;

function textOrNull(value: string | null | undefined): string | null {
  const trimmed = value?.trim();
  return trimmed ? trimmed : null;
}

/**
 * Public leadership block: null when switched off or when neither card has content.
 * The president card needs a name; the founder card needs the switch and a public coach.
 */
export function toPublicLeadership(
  settings: SiteSettings | undefined,
  founder: ResolvedHistoryFounder | null,
): PublicHistoryLeadership | null {
  if (!settings?.leadershipEnabled) return null;
  const presidentName = textOrNull(settings.presidentName);
  const showFounder = settings.leadershipShowFounder !== false && founder != null;
  if (!presidentName && !showFounder) return null;
  return {
    id: settings.id,
    leadershipTitle: textOrNull(settings.leadershipTitle),
    leadershipIntro: textOrNull(settings.leadershipIntro),
    presidentName,
    presidentRoleLabel: presidentName ? textOrNull(settings.presidentRoleLabel) : null,
    presidentQuote: presidentName ? textOrNull(settings.presidentQuote) : null,
    presidentPhotoKey: presidentName ? textOrNull(settings.presidentPhotoKey) : null,
    showFounder,
    founderBlurb: showFounder ? textOrNull(settings.founderBlurb) : null,
  };
}

@Injectable()
export class HistoryService {
  private readonly logger = new Logger(HistoryService.name);

  constructor(
    @InjectRepository(HistoryMilestone)
    private readonly milestones: Repository<HistoryMilestone>,
    @InjectRepository(PageContent)
    private readonly pages: Repository<PageContent>,
    @InjectRepository(SiteSettings)
    private readonly settings: Repository<SiteSettings>,
    @InjectRepository(Person)
    private readonly people: Repository<Person>,
    private readonly redis: RedisService,
    @InjectDataSource() private readonly dataSource: DataSource,
    @Inject(ContentTranslationsService) private readonly translations: ContentTranslationsService,
  ) {}

  async invalidatePublicCache() {
    await cacheDel(
      this.redis,
      this.logger,
      PUBLIC_HISTORY_CACHE_KEY,
      PUBLIC_SITE_CONTENT_CACHE_KEY,
    );
  }

  private async loadFounderPerson(
    personId: string | null | undefined,
  ): Promise<Person | null> {
    if (!personId?.trim()) return null;
    return this.people.findOneBy({ id: personId.trim() });
  }

  private async resolvePublicFounder(
    settings: SiteSettings | undefined,
  ): Promise<{ founder: ResolvedHistoryFounder | null; founderName: string | null }> {
    const person = await this.loadFounderPerson(settings?.historyFounderPersonId);
    const founder = toPublicFounder(person);
    return {
      founder,
      founderName: founderDisplayName(founder, settings?.historyFounderName),
    };
  }

  async getPublic(): Promise<PublicHistoryPayload> {
    const cached = await cacheGet<PublicHistoryPayload>(
      this.redis,
      this.logger,
      PUBLIC_HISTORY_CACHE_KEY,
    );
    if (cached) return cached;

    const [page, settings, milestones] = await Promise.all([
      this.pages.findOneBy({ key: PAGE_KEY }),
      this.settings.find({ order: { createdAt: "ASC" }, take: 1 }),
      this.milestones.find({ order: { sortOrder: "ASC", year: "ASC" } }),
    ]);

    const { founder, founderName } = await this.resolvePublicFounder(settings[0]);
    const payload: PublicHistoryPayload = {
      page: page ?? null,
      foundedYear: settings[0]?.historyFoundedYear ?? null,
      founder,
      founderName,
      milestones,
      leadership: toPublicLeadership(settings[0], founder),
    };
    await cacheSet(this.redis, this.logger, PUBLIC_HISTORY_CACHE_KEY, payload, 120);
    return payload;
  }

  async getAdmin() {
    const [page, settings, milestones] = await Promise.all([
      this.pages.findOneBy({ key: PAGE_KEY }),
      this.settings.find({ order: { createdAt: "ASC" }, take: 1 }),
      this.milestones.find({ order: { sortOrder: "ASC", year: "ASC" } }),
    ]);
    const row = settings[0];
    const person = await this.loadFounderPerson(row?.historyFounderPersonId);
    const founder = person && isCoachPerson(person)
      ? {
          id: person.id,
          name: person.name,
          photoKey: person.photoKey ?? null,
          published: person.published,
          publicationConsent: person.publicationConsent,
        }
      : null;
    return {
      page: page ?? null,
      foundedYear: row?.historyFoundedYear ?? null,
      founderPersonId: row?.historyFounderPersonId ?? null,
      founderName: row?.historyFounderName ?? null,
      founder,
      milestones,
      leadership: {
        settingsId: row?.id ?? null,
        leadershipEnabled: row?.leadershipEnabled ?? false,
        leadershipTitle: row?.leadershipTitle ?? null,
        leadershipIntro: row?.leadershipIntro ?? null,
        presidentName: row?.presidentName ?? null,
        presidentRoleLabel: row?.presidentRoleLabel ?? null,
        presidentQuote: row?.presidentQuote ?? null,
        presidentPhotoKey: row?.presidentPhotoKey ?? null,
        leadershipShowFounder: row?.leadershipShowFounder ?? true,
        founderBlurb: row?.founderBlurb ?? null,
      },
    };
  }

  async updateMeta(dto: UpdateHistoryMetaDto) {
    if (dto.founderPersonId !== undefined && dto.founderPersonId != null) {
      const person = await this.loadFounderPerson(dto.founderPersonId);
      if (!person || !isCoachPerson(person)) {
        throw new BadRequestException(HISTORY_FOUNDER_NOT_COACH);
      }
    }

    const touchesPage = PAGE_FIELDS.some((field) => dto[field] !== undefined);
    const translatesLeadership = LEADERSHIP_TRANSLATED_FIELDS.some(
      (field) => dto[field] !== undefined,
    );
    // Page content and site settings commit together, or not at all.
    const settingsId = await this.dataSource.transaction(async (manager) => {
      const pagesRepo = manager.getRepository(PageContent);
      const settingsRepo = manager.getRepository(SiteSettings);

      if (touchesPage) await this.savePage(pagesRepo, dto);

      const settingsRows = await settingsRepo.find({ order: { createdAt: "ASC" }, take: 1 });
      const leadershipFields = Object.fromEntries(
        LEADERSHIP_FIELDS.map((field) => [field, dto[field]]),
      ) as Partial<Pick<SiteSettings, (typeof LEADERSHIP_FIELDS)[number]>>;
      const historyFields = stripUndefined({
        historyFoundedYear: dto.foundedYear,
        historyFounderPersonId: dto.founderPersonId,
        ...leadershipFields,
      });
      if (settingsRows[0]) {
        Object.assign(settingsRows[0], historyFields);
        return (await settingsRepo.save(settingsRows[0])).id;
      }
      // First save on a fresh database: SiteSettings only requires clubName.
      const created = await settingsRepo.save(
        settingsRepo.create({
          clubName: getBrandConfig().clubName,
          historyFoundedYear: null,
          historyFounderName: null,
          historyFounderPersonId: null,
          ...historyFields,
        }),
      );
      return created.id;
    });

    await this.invalidatePublicCache();
    if (touchesPage) {
      await this.translations.enqueueStaleDeeplRefresh("history_page", PAGE_KEY);
    }
    if (translatesLeadership && settingsId) {
      await this.translations.enqueueStaleDeeplRefresh("site_settings", settingsId);
    }
    return this.getAdmin();
  }

  private async savePage(pagesRepo: Repository<PageContent>, dto: UpdateHistoryMetaDto) {
    let page = await pagesRepo.findOneBy({ key: PAGE_KEY });
    if (!page) {
      page = pagesRepo.create({
        key: PAGE_KEY,
        title: dto.title?.trim() || "História",
        intro: dto.intro ?? null,
        bodyMarkdown: dto.bodyMarkdown ?? null,
        seoTitle: dto.seoTitle ?? null,
        seoDescription: dto.seoDescription ?? null,
      });
    } else {
      Object.assign(
        page,
        stripUndefined({
          title: dto.title?.trim() || page.title,
          intro: dto.intro,
          bodyMarkdown: dto.bodyMarkdown,
          seoTitle: dto.seoTitle,
          seoDescription: dto.seoDescription,
        }),
      );
    }
    await pagesRepo.save(page);
  }

  async createMilestone(dto: UpsertHistoryMilestoneDto) {
    const max = await this.milestones
      .createQueryBuilder("m")
      .select("MAX(m.sortOrder)", "max")
      .getRawOne<{ max: string | null }>();
    const sortOrder = dto.sortOrder ?? (Number(max?.max ?? 0) + 1);
    const saved = await this.milestones.save(
      this.milestones.create({ ...stripUndefined(dto), sortOrder }),
    );
    await this.invalidatePublicCache();
    await this.translations.enqueueStaleDeeplRefresh("history_milestone", saved.id);
    return saved;
  }

  async updateMilestone(id: string, dto: UpsertHistoryMilestoneDto) {
    const existing = await this.milestones.findOneBy({ id });
    if (!existing) throw new NotFoundException("Marco histórico não encontrado");
    const saved = await this.milestones.save(Object.assign(existing, stripUndefined(dto)));
    await this.invalidatePublicCache();
    await this.translations.enqueueStaleDeeplRefresh("history_milestone", saved.id);
    return saved;
  }

  async removeMilestone(id: string) {
    const existing = await this.milestones.findOneBy({ id });
    if (!existing) throw new NotFoundException("Marco histórico não encontrado");
    await this.milestones.remove(existing);
    await this.translations.deleteForEntity("history_milestone", id);
    await this.invalidatePublicCache();
    return { ok: true };
  }

  async reorder(dto: ReorderHistoryDto) {
    const ids = dto.items.map((i) => i.id);
    if (new Set(ids).size !== ids.length) {
      throw new BadRequestException("IDs duplicados");
    }
    const rows = await this.milestones.findBy({ id: In(ids) });
    if (rows.length !== ids.length) {
      throw new NotFoundException("Um ou mais marcos não foram encontrados");
    }
    const byId = new Map(rows.map((r) => [r.id, r]));
    for (const item of dto.items) {
      const row = byId.get(item.id);
      if (!row) throw new NotFoundException("Um ou mais marcos não foram encontrados");
      row.sortOrder = item.sortOrder;
    }
    await this.milestones.save([...byId.values()]);
    await this.invalidatePublicCache();
    return this.milestones.find({ order: { sortOrder: "ASC", year: "ASC" } });
  }
}
