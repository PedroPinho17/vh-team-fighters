import {
  BadRequestException,
  Inject,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import { InjectDataSource, InjectRepository } from "@nestjs/typeorm";
import { DataSource, EntityManager, In, Not, Repository } from "typeorm";
import {
  Modality,
  Person,
  PersonCredential,
  PersonMilestone,
  PersonModality,
  PersonRole,
} from "@vh/database";
import { ContentTranslationsService } from "../content-translations/content-translations.service";
import { MediaService } from "../media/media.service";
import {
  isCvKeyForPerson,
  PERSON_CAREER_COACH_ONLY,
  PERSON_MILESTONES_ROLE_ONLY,
} from "../media/media-folders";
import { RedisService } from "../redis/redis.service";
import { nextSortOrder } from "../common/next-sort-order";
import { stripUndefined } from "../common/strip-undefined";
import {
  ConfirmPersonCvDto,
  ReorderPersonItemsDto,
  SetPersonHomeFeaturedDto,
  UpsertPersonCredentialDto,
  UpsertPersonDto,
  UpsertPersonMilestoneDto,
} from "./people.dto";
import { PUBLIC_PERSON_WHERE } from "./people.public";
import { nextPersonConsent } from "./people-consent";

export const PERSON_CONSENT_REQUIRED =
  "Para publicar este perfil, marca «Autorização para publicação»: só se publicam o nome, a fotografia e a biografia de quem o autorizou.";

export const PERSON_MODALITY_INVALID = "A modalidade escolhida já não existe. Escolhe outra.";

export const PERSON_PRIMARY_REQUIRED = "Indica a modalidade principal.";

export const PERSON_PRIMARY_NOT_IN_SELECTION =
  "A modalidade principal tem de estar entre as modalidades selecionadas.";

export const PERSON_CV_KEY_INVALID =
  "Chave de CV inválida — tem de ser um ficheiro cvs/{idPessoa}_….pdf desta pessoa.";

export const PERSON_CV_KEY_IN_USE =
  "Este CV já está associado a outro perfil. Carrega o ficheiro de novo.";

type ModalitySummary = { id: string; name: string; slug: string };

export type EnrichedPerson = Omit<
  Person,
  "personModalities" | "modality" | "milestones" | "credentials"
> & {
  modalityIds: string[];
  primaryModalityId: string | null;
  modalities: ModalitySummary[];
  milestones: PersonMilestone[];
  credentials: PersonCredential[];
};

type ModalityMutation = { modalityIds: string[]; primaryModalityId: string | null };

/** ASCII-safe download filename from the person's display name. */
export function cvDownloadFilename(name: string): string {
  const base =
    name
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/[^A-Za-z0-9._-]+/g, "-")
      .replace(/-+/g, "-")
      .replace(/^-|-$/g, "")
      .slice(0, 80) || "cv";
  return `${base}-cv.pdf`;
}

/**
 * Career milestones: the manual order (sortOrder) wins. Year (newest first) and creation time
 * only break ties, so rows that all share one sortOrder keep today's newest-first display.
 */
export const MILESTONE_ORDER = { sortOrder: "ASC", year: "DESC", createdAt: "ASC" } as const;

/** Roles that may have a Percurso (milestones). Credentials / CV / career scalars stay coach-only. */
const MILESTONE_ROLES: ReadonlySet<PersonRole> = new Set([PersonRole.COACH, PersonRole.FIGHTER]);

export type PublicFighterMilestone = Pick<
  PersonMilestone,
  "id" | "year" | "title" | "detail" | "highlight"
>;

/**
 * Athlete profile on /lutadores: oldest year first; within one year the backoffice manual
 * order (the input already comes in MILESTONE_ORDER) is kept, because Array#sort is stable.
 */
export function publicFighterMilestones(rows: PersonMilestone[]): PublicFighterMilestone[] {
  return [...rows]
    .sort((a, b) => a.year - b.year)
    .map(({ id, year, title, detail, highlight }) => ({ id, year, title, detail, highlight }));
}

@Injectable()
export class PeopleService {
  constructor(
    @InjectRepository(Person)
    private readonly people: Repository<Person>,
    @InjectRepository(PersonModality)
    private readonly personModalities: Repository<PersonModality>,
    @InjectRepository(PersonMilestone)
    private readonly milestones: Repository<PersonMilestone>,
    @InjectRepository(PersonCredential)
    private readonly credentials: Repository<PersonCredential>,
    @InjectRepository(Modality)
    private readonly modalities: Repository<Modality>,
    @InjectDataSource()
    private readonly dataSource: DataSource,
    @Inject(RedisService) private readonly redis: RedisService,
    @Inject(ContentTranslationsService) private readonly translations: ContentTranslationsService,
    @Inject(MediaService) private readonly media: MediaService,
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
        "p.cvPdfKey",
        "p.yearsExperience",
        "p.rank",
        "p.foundedYear",
        "p.championsSinceYear",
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
    // Public payload: expose hasCv only — never the storage key.
    // Career scalars, credentials and CV are coach-only on the public site; athletes keep
    // their Percurso (milestones) for the profile modal on /lutadores.
    const publicRows = enriched.map((person) => {
      const { cvPdfKey, ...rest } = person;
      if (person.role !== PersonRole.COACH) {
        return {
          ...rest,
          yearsExperience: null,
          rank: null,
          foundedYear: null,
          championsSinceYear: null,
          milestones: publicFighterMilestones(person.milestones),
          credentials: [],
          hasCv: false,
        };
      }
      return { ...rest, hasCv: Boolean(cvPdfKey) };
    });
    await this.redis.setJson(key, publicRows, 120);
    return publicRows as unknown as EnrichedPerson[];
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
    const sortOrder = dto.sortOrder ?? (await nextSortOrder(this.people, "sortOrder"));
    const { personFields, modalityMutation } = this.splitDto(dto);
    Object.assign(
      personFields,
      nextPersonConsent(null, {
        publicationConsent: dto.publicationConsent ?? false,
        by: dto.publicationConsentBy,
        role: dto.publicationConsentRole,
        name: dto.name,
      }),
    );
    this.nullCareerFieldsForFighter(personFields, dto.role);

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

    const modalityMutation = this.resolveModalityMutation(dto);
    const { personFields } = this.splitDto(dto);
    const previousConsent = {
      publicationConsent: existing.publicationConsent,
      publicationConsentAt: existing.publicationConsentAt,
      publicationConsentBy: existing.publicationConsentBy,
      publicationConsentRole: existing.publicationConsentRole,
    };
    const next = Object.assign(existing, stripUndefined(personFields));
    Object.assign(
      next,
      nextPersonConsent(previousConsent, {
        publicationConsent: next.publicationConsent,
        by: dto.publicationConsentBy,
        role: dto.publicationConsentRole,
        name: next.name,
      }),
    );
    if (modalityMutation) {
      next.modalityId = modalityMutation.primaryModalityId;
    }
    this.nullCareerFieldsForFighter(next, next.role);

    this.assertConsent(next.published, next.publicationConsent);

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

  /** Backoffice list toggle «Mostrar na página inicial» (no cap: the homepage carousel shows them all). */
  async setHomeFeatured(id: string, dto: SetPersonHomeFeaturedDto): Promise<EnrichedPerson> {
    const existing = await this.people.findOneBy({ id });
    if (!existing) throw new NotFoundException();
    if (existing.featuredOnHome === dto.featuredOnHome) return this.get(id);
    existing.featuredOnHome = dto.featuredOnHome;
    await this.people.save(existing);
    await this.invalidate();
    return this.get(id);
  }

  async remove(id: string) {
    const existing = await this.people.findOneBy({ id });
    if (!existing) throw new NotFoundException();

    const [milestoneIds, credentialIds] = await Promise.all([
      this.milestones.find({ where: { personId: id }, select: ["id"] }),
      this.credentials.find({ where: { personId: id }, select: ["id"] }),
    ]);

    await this.people.remove(existing);
    await this.translations.deleteForEntity("person", id);
    await Promise.all([
      ...milestoneIds.map((m) => this.translations.deleteForEntity("person_milestone", m.id)),
      ...credentialIds.map((c) => this.translations.deleteForEntity("person_credential", c.id)),
    ]);
    await this.media.tryDeleteCv(existing.cvPdfKey);
    await this.invalidate();
    return { ok: true };
  }

  // ---------------------------------------------------------------- milestones

  async listMilestones(personId: string) {
    await this.requireMilestonePerson(personId);
    return this.milestones.find({
      where: { personId },
      order: MILESTONE_ORDER,
    });
  }

  /**
   * Position for a new milestone that has no explicit order: newest-first among the existing
   * ones (just above the first older year; after equal years). Later rows shift down by one so
   * the manual order of the others is untouched.
   */
  private async defaultMilestoneSortOrder(personId: string, year: number): Promise<number> {
    const rows =
      (await this.milestones.find({ where: { personId }, order: MILESTONE_ORDER })) ?? [];
    const firstOlder = rows.findIndex((row) => row.year < year);
    const index = firstOlder === -1 ? rows.length : firstOlder;
    const shifted: PersonMilestone[] = [];
    rows.forEach((row, i) => {
      const target = i < index ? i : i + 1;
      if (row.sortOrder !== target) {
        row.sortOrder = target;
        shifted.push(row);
      }
    });
    if (shifted.length) await this.milestones.save(shifted);
    return index;
  }

  async createMilestone(personId: string, dto: UpsertPersonMilestoneDto) {
    await this.requireMilestonePerson(personId);
    const sortOrder =
      dto.sortOrder ?? (await this.defaultMilestoneSortOrder(personId, dto.year));
    const saved = await this.milestones.save(
      this.milestones.create({
        personId,
        year: dto.year,
        title: dto.title,
        detail: dto.detail ?? null,
        highlight: dto.highlight ?? false,
        sortOrder,
      }),
    );
    await this.invalidate();
    await this.translations.enqueueStaleDeeplRefresh("person_milestone", saved.id);
    return saved;
  }

  async updateMilestone(personId: string, id: string, dto: UpsertPersonMilestoneDto) {
    await this.requireMilestonePerson(personId);
    const existing = await this.requireOwnedMilestone(personId, id);
    Object.assign(
      existing,
      stripUndefined({
        year: dto.year,
        title: dto.title,
        detail: dto.detail,
        highlight: dto.highlight,
        sortOrder: dto.sortOrder,
      }),
    );
    const saved = await this.milestones.save(existing);
    await this.invalidate();
    await this.translations.enqueueStaleDeeplRefresh("person_milestone", saved.id);
    return saved;
  }

  async removeMilestone(personId: string, id: string) {
    await this.requireMilestonePerson(personId);
    const existing = await this.requireOwnedMilestone(personId, id);
    await this.milestones.remove(existing);
    await this.translations.deleteForEntity("person_milestone", id);
    await this.invalidate();
    return { ok: true };
  }

  async reorderMilestones(personId: string, dto: ReorderPersonItemsDto) {
    await this.requireMilestonePerson(personId);
    const ids = dto.items.map((i) => i.id);
    if (new Set(ids).size !== ids.length) {
      throw new BadRequestException("IDs duplicados");
    }
    const rows = await this.milestones.findBy({ id: In(ids), personId });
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
    await this.invalidate();
    return this.milestones.find({
      where: { personId },
      order: MILESTONE_ORDER,
    });
  }

  // ---------------------------------------------------------------- credentials

  async createCredential(personId: string, dto: UpsertPersonCredentialDto) {
    await this.requireCoachPerson(personId);
    const sortOrder =
      dto.sortOrder ?? (await nextSortOrder(this.credentials, "sortOrder"));
    const saved = await this.credentials.save(
      this.credentials.create({
        personId,
        title: dto.title,
        issuer: dto.issuer ?? null,
        year: dto.year ?? null,
        sortOrder,
      }),
    );
    await this.invalidate();
    await this.translations.enqueueStaleDeeplRefresh("person_credential", saved.id);
    return saved;
  }

  async updateCredential(personId: string, id: string, dto: UpsertPersonCredentialDto) {
    await this.requireCoachPerson(personId);
    const existing = await this.requireOwnedCredential(personId, id);
    Object.assign(
      existing,
      stripUndefined({
        title: dto.title,
        issuer: dto.issuer,
        year: dto.year,
        sortOrder: dto.sortOrder,
      }),
    );
    const saved = await this.credentials.save(existing);
    await this.invalidate();
    await this.translations.enqueueStaleDeeplRefresh("person_credential", saved.id);
    return saved;
  }

  async removeCredential(personId: string, id: string) {
    await this.requireCoachPerson(personId);
    const existing = await this.requireOwnedCredential(personId, id);
    await this.credentials.remove(existing);
    await this.translations.deleteForEntity("person_credential", id);
    await this.invalidate();
    return { ok: true };
  }

  async reorderCredentials(personId: string, dto: ReorderPersonItemsDto) {
    await this.requireCoachPerson(personId);
    const ids = dto.items.map((i) => i.id);
    if (new Set(ids).size !== ids.length) {
      throw new BadRequestException("IDs duplicados");
    }
    const rows = await this.credentials.findBy({ id: In(ids), personId });
    if (rows.length !== ids.length) {
      throw new NotFoundException("Uma ou mais credenciais não foram encontradas");
    }
    const byId = new Map(rows.map((r) => [r.id, r]));
    for (const item of dto.items) {
      const row = byId.get(item.id);
      if (!row) throw new NotFoundException("Uma ou mais credenciais não foram encontradas");
      row.sortOrder = item.sortOrder;
    }
    await this.credentials.save([...byId.values()]);
    await this.invalidate();
    return this.credentials.find({
      where: { personId },
      order: { sortOrder: "ASC" },
    });
  }

  // ---------------------------------------------------------------- CV

  async confirmCv(personId: string, dto: ConfirmPersonCvDto): Promise<EnrichedPerson> {
    const person = await this.requireCoachPerson(personId);
    const key = dto.key.trim();
    if (!isCvKeyForPerson(key, personId)) {
      throw new BadRequestException(PERSON_CV_KEY_INVALID);
    }
    const taken = await this.people.existsBy({ cvPdfKey: key, id: Not(personId) });
    if (taken) {
      throw new BadRequestException(PERSON_CV_KEY_IN_USE);
    }
    await this.media.assertCvObjectValid(key);
    const previous = person.cvPdfKey;
    person.cvPdfKey = key;
    await this.people.save(person);
    if (previous && previous !== key) {
      await this.media.tryDeleteCv(previous);
    }
    await this.invalidate();
    return this.get(personId);
  }

  async removeCv(personId: string): Promise<EnrichedPerson> {
    const person = await this.requireCoachPerson(personId);
    const previous = person.cvPdfKey;
    person.cvPdfKey = null;
    await this.people.save(person);
    await this.media.tryDeleteCv(previous);
    await this.invalidate();
    return this.get(personId);
  }

  async getPublicCv(id: string): Promise<{ buffer: Buffer; filename: string }> {
    const person = await this.people.findOne({
      where: { id, role: PersonRole.COACH, ...PUBLIC_PERSON_WHERE },
      select: { id: true, name: true, cvPdfKey: true },
    });
    if (!person?.cvPdfKey) throw new NotFoundException();
    const buffer = await this.media.tryGetObjectBuffer(person.cvPdfKey);
    if (!buffer) throw new NotFoundException();
    return { buffer, filename: cvDownloadFilename(person.name) };
  }

  // ---------------------------------------------------------------- helpers

  private async requirePerson(id: string): Promise<Person> {
    const person = await this.people.findOneBy({ id });
    if (!person) throw new NotFoundException();
    return person;
  }

  /** Career nested routes — only COACH. FIGHTER gets 400 with a clear pt-PT message. */
  private async requireCoachPerson(id: string): Promise<Person> {
    const person = await this.requirePerson(id);
    if (person.role !== PersonRole.COACH) {
      throw new BadRequestException(PERSON_CAREER_COACH_ONLY);
    }
    return person;
  }

  /** Percurso nested routes — COACH and FIGHTER. Any other role gets 400. */
  private async requireMilestonePerson(id: string): Promise<Person> {
    const person = await this.requirePerson(id);
    if (!MILESTONE_ROLES.has(person.role)) {
      throw new BadRequestException(PERSON_MILESTONES_ROLE_ONLY);
    }
    return person;
  }

  private async requireOwnedMilestone(personId: string, id: string): Promise<PersonMilestone> {
    const existing = await this.milestones.findOneBy({ id });
    if (!existing || existing.personId !== personId) throw new NotFoundException();
    return existing;
  }

  private async requireOwnedCredential(
    personId: string,
    id: string,
  ): Promise<PersonCredential> {
    const existing = await this.credentials.findOneBy({ id });
    if (!existing || existing.personId !== personId) throw new NotFoundException();
    return existing;
  }

  private splitDto(dto: UpsertPersonDto) {
    const {
      modalityIds: _modalityIds,
      primaryModalityId: _primaryModalityId,
      modalityId: _modalityId,
      publicationConsentBy: _consentBy,
      publicationConsentRole: _consentRole,
      ...personFields
    } = dto;
    const modalityMutation = this.resolveModalityMutation(dto);
    return { personFields, modalityMutation };
  }

  /**
   * Career scalars are coach-only. FIGHTER rows store NULL; milestones / credentials /
   * cvPdfKey are left untouched (may remain from a previous COACH role).
   */
  private nullCareerFieldsForFighter(
    fields: {
      yearsExperience?: number | null;
      rank?: string | null;
      foundedYear?: number | null;
      championsSinceYear?: number | null;
    },
    role: PersonRole,
  ): void {
    if (role !== PersonRole.FIGHTER) return;
    fields.yearsExperience = null;
    fields.rank = null;
    fields.foundedYear = null;
    fields.championsSinceYear = null;
  }

  /** RGPD: a profile is only published with the person's authorisation. */
  private assertConsent(published: boolean, consent: boolean) {
    if (published && !consent) throw new BadRequestException(PERSON_CONSENT_REQUIRED);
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
    const ids = people.map((p) => p.id);
    const [map, milestonesByPerson, credentialsByPerson] = await Promise.all([
      this.modalityMap(ids),
      this.milestonesByPerson(ids),
      this.credentialsByPerson(ids),
    ]);
    return people.map((person) =>
      this.toEnriched(person, map, milestonesByPerson, credentialsByPerson),
    );
  }

  private toEnriched(
    person: Person,
    map: Map<string, ModalitySummary[]>,
    milestonesByPerson: Map<string, PersonMilestone[]>,
    credentialsByPerson: Map<string, PersonCredential[]>,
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

    const {
      personModalities: _pm,
      modality: _mod,
      milestones: _ms,
      credentials: _cr,
      ...rest
    } = person;
    return {
      ...rest,
      modalityIds: modalities.map((m) => m.id),
      primaryModalityId: person.modalityId,
      modalities,
      milestones: milestonesByPerson.get(person.id) ?? [],
      credentials: credentialsByPerson.get(person.id) ?? [],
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

  private async milestonesByPerson(personIds: string[]) {
    const map = new Map<string, PersonMilestone[]>();
    if (!personIds.length) return map;
    const rows = await this.milestones.find({
      where: { personId: In(personIds) },
      order: MILESTONE_ORDER,
    });
    for (const row of rows) {
      const list = map.get(row.personId) ?? [];
      list.push(row);
      map.set(row.personId, list);
    }
    return map;
  }

  private async credentialsByPerson(personIds: string[]) {
    const map = new Map<string, PersonCredential[]>();
    if (!personIds.length) return map;
    const rows = await this.credentials.find({
      where: { personId: In(personIds) },
      order: { sortOrder: "ASC" },
    });
    for (const row of rows) {
      const list = map.get(row.personId) ?? [];
      list.push(row);
      map.set(row.personId, list);
    }
    return map;
  }

  private async invalidate() {
    const keys = await this.redis.client.keys("public:people:*");
    // Founder photo/name/publish state also feed /historia and site-content badges.
    const extra = ["public:history", "public:site-content"];
    const all = [...keys, ...extra];
    if (all.length) await this.redis.del(...all);
  }
}
