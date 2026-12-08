import {
  ConflictException,
  Inject,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import { InjectRepository } from "@nestjs/typeorm";
import { Repository } from "typeorm";
import { MemberModality, Modality, SlugRedirect, TrainingSlot } from "@vh/database";
import { findSlugRedirect, rememberSlugChange } from "../common/slug-redirects";
import { nextSortOrder } from "../common/next-sort-order";
import { stripUndefined } from "../common/strip-undefined";
import { isForeignKeyViolation, isUniqueViolation } from "../common/db-errors";
import { ContentTranslationsService } from "../content-translations/content-translations.service";
import { RedisService } from "../redis/redis.service";
import { SiteContentService } from "../site-content/site-content.service";
import { UpsertModalityDto } from "./modalities.dto";

export const MODALITY_IN_USE =
  "Não é possível eliminar uma modalidade com atletas associados. Despublica-a em vez de eliminar.";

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

  /** Keeps the legacy TrainingSlot.modality text equal to the catalogue name. */
  private async syncSlotNames(modalityId: string, name: string) {
    const result = await this.slots.update({ modalityId }, { modality: name });
    if (result.affected) {
      await this.redis.del(SCHEDULE_CACHE_KEY).catch(() => undefined);
    }
  }
}
