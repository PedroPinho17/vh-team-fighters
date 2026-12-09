import {
  BadRequestException,
  ConflictException,
  Inject,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import { InjectDataSource, InjectRepository } from "@nestjs/typeorm";
import { DataSource, EntityManager, In, Not, Repository } from "typeorm";
import { Modality, Person, PersonModality, PersonRole } from "@vh/database";
import { HOME_FEATURED_MAX, homeFeaturedLimitMessage } from "@vh/shared";
import { ContentTranslationsService } from "../content-translations/content-translations.service";
import { RedisService } from "../redis/redis.service";
import { nextSortOrder } from "../common/next-sort-order";
import { stripUndefined } from "../common/strip-undefined";
import { SetPersonHomeFeaturedDto, UpsertPersonDto } from "./people.dto";
import { PUBLIC_PERSON_WHERE } from "./people.public";

export const PERSON_CONSENT_REQUIRED =
  "Para publicar este perfil, marca «Autorização para publicação»: só se publicam o nome, a fotografia e a biografia de quem o autorizou.";

export const PERSON_MODALITY_INVALID = "A modalidade escolhida já não existe. Escolhe outra.";

export const PERSON_PRIMARY_REQUIRED = "Indica a modalidade principal.";

export const PERSON_PRIMARY_NOT_IN_SELECTION =
  "A modalidade principal tem de estar entre as modalidades selecionadas.";

type ModalitySummary = { id: string; name: string; slug: string };

export type EnrichedPerson = Omit<Person, "personModalities" | "modality"> & {
  modalityIds: string[];
  primaryModalityId: string | null;
  modalities: ModalitySummary[];
};

type ModalityMutation = { modalityIds: string[]; primaryModalityId: string | null };

@Injectable()
export class PeopleService {
  constructor(
    @InjectRepository(Person)
    private readonly people: Repository<Person>,
    @InjectRepository(PersonModality)
    private readonly personModalities: Repository<PersonModality>,
    @InjectRepository(Modality)
    private readonly modalities: Repository<Modality>,
    @InjectDataSource()
    private readonly dataSource: DataSource,
    @Inject(RedisService) private readonly redis: RedisService,
    @Inject(ContentTranslationsService) private readonly translations: ContentTranslationsService,
  ) {}

  private cacheKey(role?: string, modalitySlug?: string) {
    const base = `public:people:${role ?? "all"}`;
    return modalitySlug ? `${base}:${modalitySlug}` : base;
  }

  /** Published people with publication consent only, in display order. */
  async listPublic(role?: PersonRole, modalitySlug?: string): Promise<EnrichedPerson[]> {
    const key = this.cacheKey(role, modalitySlug);
    const cached = await this.redis.getJson<EnrichedPerson[]>(key);
    if (cached) return cached;

    const qb = this.people
      .createQueryBuilder("p")
      .select([
        "p.id",
        "p.role",
        "p.name",
        "p.bio",
        "p.photoKey",
        "p.weightKg",
        "p.titles",
        "p.sortOrder",
        "p.featuredOnHome",
        "p.modalityId",
      ])
      .where("p.published = :published", { published: PUBLIC_PERSON_WHERE.published })
      .andWhere("p.publicationConsent = :consent", {
        consent: PUBLIC_PERSON_WHERE.publicationConsent,
      });

    if (role) qb.andWhere("p.role = :role", { role });
    if (modalitySlug) {
      qb.innerJoin(PersonModality, "pm", "pm.personId = p.id").innerJoin(
        Modality,
        "mod",
        "mod.id = pm.modalityId AND mod.slug = :modalitySlug",
        { modalitySlug },
      );
    }

    qb.orderBy("p.sortOrder", "ASC").addOrderBy("p.name", "ASC");
    const rows = await qb.getMany();
    const enriched = await this.enrich(rows);
    await this.redis.setJson(key, enriched, 120);
    return enriched;
  }

  async listAdmin(): Promise<EnrichedPerson[]> {
    const rows = await this.people.find({
      order: { role: "ASC", sortOrder: "ASC" },
    });
    return this.enrich(rows);
  }

  async get(id: string): Promise<EnrichedPerson> {
    const person = await this.people.findOneBy({ id });
    if (!person) throw new NotFoundException();
    const [enriched] = await this.enrich([person]);
    return enriched;
  }

  async create(dto: UpsertPersonDto): Promise<EnrichedPerson> {
    this.assertConsent(dto.published ?? true, dto.publicationConsent ?? false);
    if (dto.featuredOnHome) await this.assertCanFeature(dto.role, null);
    const sortOrder = dto.sortOrder ?? (await nextSortOrder(this.people, "sortOrder"));
    const { personFields, modalityMutation } = this.splitDto(dto);

    const person = await this.dataSource.transaction(async (manager) => {
      const peopleRepo = manager.withRepository(this.people);
      const created = peopleRepo.create({
        ...personFields,
        sortOrder,
        modalityId: modalityMutation?.primaryModalityId ?? null,
      });
      const saved = await peopleRepo.save(created);
      if (modalityMutation) {
        await this.syncPersonModalities(saved.id, modalityMutation, manager);
      }
      return saved;
    });

    await this.invalidate();
    return this.get(person.id);
  }

  async update(id: string, dto: UpsertPersonDto): Promise<EnrichedPerson> {
    const existing = await this.people.findOneBy({ id });
    if (!existing) throw new NotFoundException();
    const wasFeatured = existing.featuredOnHome;
    const previousRole = existing.role;

    const modalityMutation = this.resolveModalityMutation(dto);
    const { personFields } = this.splitDto(dto);
    const next = Object.assign(existing, stripUndefined(personFields));
    if (modalityMutation) {
      next.modalityId = modalityMutation.primaryModalityId;
    }

    this.assertConsent(next.published, next.publicationConsent);
    if (next.featuredOnHome && (!wasFeatured || next.role !== previousRole)) {
      await this.assertCanFeature(next.role, id);
    }

    await this.dataSource.transaction(async (manager) => {
      const peopleRepo = manager.withRepository(this.people);
      await peopleRepo.save(next);
      if (modalityMutation) {
        await this.syncPersonModalities(id, modalityMutation, manager);
      }
    });

    await this.invalidate();
    await this.translations.enqueueStaleDeeplRefresh("person", id);
    return this.get(id);
  }

  /** Backoffice list toggle «Mostrar na página inicial». */
  async setHomeFeatured(id: string, dto: SetPersonHomeFeaturedDto): Promise<EnrichedPerson> {
    const existing = await this.people.findOneBy({ id });
    if (!existing) throw new NotFoundException();
    if (existing.featuredOnHome === dto.featuredOnHome) return this.get(id);
    if (dto.featuredOnHome) await this.assertCanFeature(existing.role, id);
    existing.featuredOnHome = dto.featuredOnHome;
    await this.people.save(existing);
    await this.invalidate();
    return this.get(id);
  }

  async remove(id: string) {
    const existing = await this.people.findOneBy({ id });
    if (!existing) throw new NotFoundException();
    await this.people.remove(existing);
    await this.translations.deleteForEntity("person", id);
    await this.invalidate();
    return { ok: true };
  }

  private splitDto(dto: UpsertPersonDto) {
    const {
      modalityIds: _modalityIds,
      primaryModalityId: _primaryModalityId,
      modalityId: _modalityId,
      ...personFields
    } = dto;
    const modalityMutation = this.resolveModalityMutation(dto);
    return { personFields, modalityMutation };
  }

  /** RGPD: a profile is only published with the person's authorisation. */
  private assertConsent(published: boolean, consent: boolean) {
    if (published && !consent) throw new BadRequestException(PERSON_CONSENT_REQUIRED);
  }

  /** At most HOME_FEATURED_MAX featured per role (coaches and fighters are counted apart). */
  private async assertCanFeature(role: PersonRole, selfId: string | null) {
    const featured = await this.people.count({
      where: { role, featuredOnHome: true, ...(selfId ? { id: Not(selfId) } : {}) },
    });
    if (featured >= HOME_FEATURED_MAX) {
      throw new ConflictException(homeFeaturedLimitMessage(role));
    }
  }

  /**
   * Returns null when the DTO omits all modality fields (no change on update).
   * Back-compat: `modalityId` alone becomes a single-id selection.
   */
  private resolveModalityMutation(dto: UpsertPersonDto): ModalityMutation | null {
    const hasArray = dto.modalityIds !== undefined;
    const hasLegacy = dto.modalityId !== undefined;
    const hasPrimary = dto.primaryModalityId !== undefined;
    if (!hasArray && !hasLegacy && !hasPrimary) return null;

    let modalityIds: string[];
    if (hasArray) {
      modalityIds = [...new Set((dto.modalityIds ?? []).map((id) => id.trim()).filter(Boolean))];
    } else if (hasLegacy) {
      modalityIds = dto.modalityId ? [dto.modalityId.trim()] : [];
    } else {
      throw new BadRequestException(PERSON_PRIMARY_REQUIRED);
    }

    if (modalityIds.length === 0) {
      return { modalityIds: [], primaryModalityId: null };
    }

    const explicitPrimary = (dto.primaryModalityId ?? dto.modalityId)?.trim() || null;
    let primaryModalityId = explicitPrimary;
    if (modalityIds.length === 1) {
      primaryModalityId = modalityIds[0];
    } else if (!primaryModalityId) {
      throw new BadRequestException(PERSON_PRIMARY_REQUIRED);
    } else if (!modalityIds.includes(primaryModalityId)) {
      throw new BadRequestException(PERSON_PRIMARY_NOT_IN_SELECTION);
    }

    return { modalityIds, primaryModalityId };
  }

  private async assertPublishedModalities(ids: string[]): Promise<ModalitySummary[]> {
    const unique = [...new Set(ids.map((id) => id.trim()).filter(Boolean))];
    if (!unique.length) return [];
    const found = await this.modalities.find({
      where: { id: In(unique), published: true },
      select: ["id", "name", "slug", "order"],
      order: { order: "ASC", name: "ASC" },
    });
    if (found.length !== unique.length) {
      throw new BadRequestException(PERSON_MODALITY_INVALID);
    }
    const byId = new Map(found.map((m) => [m.id, m]));
    return unique.map((id) => {
      const mod = byId.get(id)!;
      return { id: mod.id, name: mod.name, slug: mod.slug };
    });
  }

  private async syncPersonModalities(
    personId: string,
    mutation: ModalityMutation,
    manager: EntityManager,
  ) {
    const validated = await this.assertPublishedModalities(mutation.modalityIds);
    const pmRepo = manager.withRepository(this.personModalities);
    const peopleRepo = manager.withRepository(this.people);

    await pmRepo.delete({ personId });
    if (validated.length) {
      await pmRepo.save(
        validated.map((mod) => pmRepo.create({ personId, modalityId: mod.id })),
      );
    }
    await peopleRepo.update(personId, { modalityId: mutation.primaryModalityId });
  }

  private async enrich(people: Person[]): Promise<EnrichedPerson[]> {
    if (!people.length) return [];
    const map = await this.modalityMap(people.map((p) => p.id));
    return people.map((person) => this.toEnriched(person, map));
  }

  private toEnriched(
    person: Person,
    map: Map<string, ModalitySummary[]>,
  ): EnrichedPerson {
    const all = map.get(person.id) ?? [];
    const primaryId = person.modalityId;
    const modalities =
      primaryId && all.some((m) => m.id === primaryId)
        ? [
            all.find((m) => m.id === primaryId)!,
            ...all.filter((m) => m.id !== primaryId),
          ]
        : all;

    const { personModalities: _pm, modality: _mod, ...rest } = person;
    return {
      ...rest,
      modalityIds: modalities.map((m) => m.id),
      primaryModalityId: person.modalityId,
      modalities,
    };
  }

  private async modalityMap(personIds: string[]) {
    const map = new Map<string, ModalitySummary[]>();
    if (!personIds.length) return map;

    const raw = await this.personModalities
      .createQueryBuilder("pm")
      .innerJoin("pm.modality", "mod")
      .select("pm.personId", "personId")
      .addSelect("mod.id", "id")
      .addSelect("mod.name", "name")
      .addSelect("mod.slug", "slug")
      .where("pm.personId IN (:...personIds)", { personIds })
      .orderBy("mod.order", "ASC")
      .addOrderBy("mod.name", "ASC")
      .getRawMany<{ personId: string; id: string; name: string; slug: string }>();

    for (const row of raw) {
      const list = map.get(row.personId) ?? [];
      list.push({ id: row.id, name: row.name, slug: row.slug });
      map.set(row.personId, list);
    }
    return map;
  }

  private async invalidate() {
    const keys = await this.redis.client.keys("public:people:*");
    if (keys.length) await this.redis.del(...keys);
  }
}