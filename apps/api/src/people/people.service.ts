import {
  BadRequestException,
  ConflictException,
  Inject,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import { InjectRepository } from "@nestjs/typeorm";
import { Not, Repository } from "typeorm";
import { Person, PersonRole } from "@vh/database";
import { HOME_FEATURED_MAX, homeFeaturedLimitMessage } from "@vh/shared";
import { ContentTranslationsService } from "../content-translations/content-translations.service";
import { RedisService } from "../redis/redis.service";
import { nextSortOrder } from "../common/next-sort-order";
import { stripUndefined } from "../common/strip-undefined";
import { isForeignKeyViolation } from "../common/db-errors";
import { SetPersonHomeFeaturedDto, UpsertPersonDto } from "./people.dto";
import { PUBLIC_PERSON_SELECT, PUBLIC_PERSON_WHERE } from "./people.public";

export const PERSON_CONSENT_REQUIRED =
  "Para publicar este perfil, marca «Autorização para publicação»: só se publicam o nome, a fotografia e a biografia de quem o autorizou.";

export const PERSON_MODALITY_INVALID = "A modalidade escolhida já não existe. Escolhe outra.";

@Injectable()
export class PeopleService {
  constructor(
    @InjectRepository(Person)
    private readonly people: Repository<Person>,
    @Inject(RedisService) private readonly redis: RedisService,
    @Inject(ContentTranslationsService) private readonly translations: ContentTranslationsService,
  ) {}

  private cacheKey(role?: string) {
    return `public:people:${role ?? "all"}`;
  }

  /** Published people with publication consent only, in display order. */
  async listPublic(role?: PersonRole) {
    const key = this.cacheKey(role);
    const cached = await this.redis.getJson(key);
    if (cached) return cached;
    const people = await this.people.find({
      select: PUBLIC_PERSON_SELECT,
      where: { ...PUBLIC_PERSON_WHERE, ...(role ? { role } : {}) },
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
    // The entity publishes by default; consent never does.
    this.assertConsent(dto.published ?? true, dto.publicationConsent ?? false);
    if (dto.featuredOnHome) await this.assertCanFeature(dto.role, null);
    const sortOrder = dto.sortOrder ?? (await nextSortOrder(this.people, "sortOrder"));
    const person = await this.saveMapped(this.people.create({ ...dto, sortOrder }));
    await this.invalidate();
    return person;
  }

  async update(id: string, dto: UpsertPersonDto) {
    const existing = await this.people.findOneBy({ id });
    if (!existing) throw new NotFoundException();
    const wasFeatured = existing.featuredOnHome;
    const previousRole = existing.role;
    const next = Object.assign(existing, stripUndefined(dto));
    this.assertConsent(next.published, next.publicationConsent);
    // Turning the flag on, or moving a featured person to the other list, takes a slot.
    if (next.featuredOnHome && (!wasFeatured || next.role !== previousRole)) {
      await this.assertCanFeature(next.role, id);
    }
    const person = await this.saveMapped(next);
    await this.invalidate();
    await this.translations.enqueueStaleDeeplRefresh("person", person.id);
    return person;
  }

  /** Backoffice list toggle «Mostrar na página inicial». */
  async setHomeFeatured(id: string, dto: SetPersonHomeFeaturedDto) {
    const existing = await this.people.findOneBy({ id });
    if (!existing) throw new NotFoundException();
    if (existing.featuredOnHome === dto.featuredOnHome) return existing;
    if (dto.featuredOnHome) await this.assertCanFeature(existing.role, id);
    existing.featuredOnHome = dto.featuredOnHome;
    const person = await this.people.save(existing);
    await this.invalidate();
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

  /** 400 in pt-PT instead of a 500 when modalityId points to no modality. */
  private async saveMapped(person: Person) {
    try {
      return await this.people.save(person);
    } catch (error) {
      if (isForeignKeyViolation(error)) throw new BadRequestException(PERSON_MODALITY_INVALID);
      throw error;
    }
  }

  private async invalidate() {
    await this.redis.del(
      this.cacheKey(),
      this.cacheKey("FIGHTER"),
      this.cacheKey("COACH"),
    );
  }
}
