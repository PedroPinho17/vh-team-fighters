import {
  ConflictException,
  Inject,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import { InjectRepository } from "@nestjs/typeorm";
import { Not, Repository } from "typeorm";
import {
  GraduationRank,
  MemberGraduation,
  MemberModality,
  Modality,
  SlugRedirect,
  TrainingSlot,
} from "@vh/database";
import { homeFeaturedLimitMessage } from "@vh/shared";
import { findSlugRedirect, rememberSlugChange } from "../common/slug-redirects";
import { nextSortOrder } from "../common/next-sort-order";
import { stripUndefined } from "../common/strip-undefined";
import { isForeignKeyViolation, isUniqueViolation } from "../common/db-errors";
import { ContentTranslationsService } from "../content-translations/content-translations.service";
import { RedisService } from "../redis/redis.service";
import { SiteContentService } from "../site-content/site-content.service";
import { SetHomeFeaturedDto, UpsertModalityDto } from "./modalities.dto";

export const MODALITY_IN_USE =
  "Não é possível eliminar uma modalidade com atletas associados. Despublica-a em vez de eliminar.";

export const MODALITY_HAS_GRADUATIONS =
  "Não é possível eliminar uma modalidade com escalas de cintos ou graduações. Remove-as primeiro ou despublica a modalidade.";

export const MODALITY_FEATURED_LIMIT = homeFeaturedLimitMessage("modality");

/** Same key ScheduleService caches the public timetable under. */
const SCHEDULE_CACHE_KEY = "public:schedule";

@Injectable()
export class ModalitiesService {
  constructor(
    @InjectRepository(Modality)
    private readonly modalities: Repository<Modality>,
    @Inject(SiteContentService) private readonly siteContent: SiteContentService,
    @InjectRepository(MemberModality)
    private readonly memberModalities: Repository<MemberModality>,
    @InjectRepository(TrainingSlot)
    private readonly slots: Repository<TrainingSlot>,
    @Inject(RedisService) private readonly redis: RedisService,
    @Inject(ContentTranslationsService) private readonly translations: ContentTranslationsService,
    @InjectRepository(SlugRedirect)
    private readonly slugRedirects: Repository<SlugRedirect>,
    @InjectRepository(GraduationRank)
    private readonly graduationRanks: Repository<GraduationRank>,
    @InjectRepository(MemberGraduation)
    private readonly memberGraduations: Repository<MemberGraduation>,
  ) {}

  /**
   * Current public slug for an address: the slug itself when it is live, or the new slug
   * of a modality whose slug changed (old links keep working). Unpublished: not found.
   */
  async resolvePublicSlug(slug: string): Promise<{ slug: string }> {
    const current = await this.modalities.findOneBy({ slug, published: true });
    if (current) return { slug: current.slug };
    const id = await findSlugRedirect(this.slugRedirects, "modality", slug);
    const moved = id ? await this.modalities.findOneBy({ id, published: true }) : null;
    if (!moved) throw new NotFoundException("Modalidade não encontrada");
    return { slug: moved.slug };
  }

  listAdmin() {
    return this.modalities.find({ order: { order: "ASC", name: "ASC" } });
  }

  async getAdmin(id: string) {
    const modality = await this.modalities.findOneBy({ id });
    if (!modality) throw new NotFoundException("Modalidade não encontrada");
    return modality;
  }

  async create(dto: UpsertModalityDto) {
    try {
      if (dto.featuredOnHome) await this.assertCanFeature(null);
      const order = dto.order ?? (await nextSortOrder(this.modalities, "order"));
      const saved = await this.modalities.save(this.modalities.create({ ...dto, order }));
      await this.siteContent.invalidatePublic();
      return saved;
    } catch (error) {
      if (isUniqueViolation(error)) {
        throw new ConflictException("Já existe uma modalidade com este slug.");
      }
      throw error;
    }
  }

  async update(id: string, dto: UpsertModalityDto) {
    const existing = await this.modalities.findOneBy({ id });
    if (!existing) throw new NotFoundException("Modalidade não encontrada");
    const previousName = existing.name;
    const previousSlug = existing.slug;
    if (dto.featuredOnHome && !existing.featuredOnHome) await this.assertCanFeature(id);
    try {
      const saved = await this.modalities.save(
        Object.assign(existing, stripUndefined(dto)),
      );
      if (saved.name !== previousName) await this.syncSlotNames(saved.id, saved.name);
      await rememberSlugChange(this.slugRedirects, "modality", saved.id, previousSlug, saved.slug);
      await this.siteContent.invalidatePublic();
      await this.translations.enqueueStaleDeeplRefresh("modality", saved.id);
      return saved;
    } catch (error) {
      if (isUniqueViolation(error)) {
        throw new ConflictException("Já existe uma modalidade com este slug.");
      }
      throw error;
    }
  }

  async remove(id: string) {
    const existing = await this.modalities.findOneBy({ id });
    if (!existing) throw new NotFoundException("Modalidade não encontrada");
    // MemberModality keeps ended enrolments too (history), and its FK is RESTRICT.
    const linked = await this.memberModalities.count({ where: { modalityId: id } });
    if (linked > 0) throw new ConflictException(MODALITY_IN_USE);
    const [rankCount, gradCount] = await Promise.all([
      this.graduationRanks.count({ where: { modalityId: id } }),
      this.memberGraduations.count({ where: { modalityId: id } }),
    ]);
    if (rankCount + gradCount > 0) throw new ConflictException(MODALITY_HAS_GRADUATIONS);
    try {
      await this.modalities.remove(existing);
    } catch (error) {
      // A link created between the count and the delete.
      if (isForeignKeyViolation(error)) throw new ConflictException(MODALITY_IN_USE);
      throw error;
    }
    await this.translations.deleteForEntity("modality", id);
    await this.siteContent.invalidatePublic();
    return { ok: true };
  }

  /** Backoffice list toggle «Mostrar na página inicial». */
  async setHomeFeatured(id: string, dto: SetHomeFeaturedDto) {
    const existing = await this.modalities.findOneBy({ id });
    if (!existing) throw new NotFoundException("Modalidade não encontrada");
    if (existing.featuredOnHome === dto.featuredOnHome) return existing;
    if (dto.featuredOnHome) await this.assertCanFeature(id);
    existing.featuredOnHome = dto.featuredOnHome;
    const saved = await this.modalities.save(existing);
    await this.siteContent.invalidatePublic();
    return saved;
  }

  /** At most SiteSettings.homeFeaturedMax featured modalities (published or not: each holds a slot). */
  private async assertCanFeature(selfId: string | null) {
    const [featured, max] = await Promise.all([
      this.modalities.count({
        where: { featuredOnHome: true, ...(selfId ? { id: Not(selfId) } : {}) },
      }),
      this.siteContent.getHomeFeaturedMax(),
    ]);
    if (featured >= max) throw new ConflictException(homeFeaturedLimitMessage("modality", max));
  }

  /** Keeps the legacy TrainingSlot.modality text equal to the catalogue name. */
  private async syncSlotNames(modalityId: string, name: string) {
    const result = await this.slots.update({ modalityId }, { modality: name });
    if (result.affected) {
      await this.redis.del(SCHEDULE_CACHE_KEY).catch(() => undefined);
    }
  }
}
