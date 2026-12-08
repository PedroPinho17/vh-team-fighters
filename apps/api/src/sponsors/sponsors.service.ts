import {
  BadRequestException,
  ForbiddenException,
  Inject,
  Injectable,
  Logger,
  NotFoundException,
} from "@nestjs/common";
import { InjectRepository } from "@nestjs/typeorm";
import { Repository } from "typeorm";
import { Sponsor, UserRole } from "@vh/database";
import { isAdminOrAbove } from "../auth/role-hierarchy";
import { RedisService } from "../redis/redis.service";
import { nextSortOrder } from "../common/next-sort-order";
import { stripUndefined } from "../common/strip-undefined";
import { cacheDel, cacheGet, cacheSet } from "../common/redis-cache";
import {
  PublicSponsorDto,
  SPONSOR_INTERNAL_FIELDS,
  UpsertSponsorDto,
} from "./sponsors.dto";

const CACHE_KEY = "public:sponsors";
const CACHE_TTL = 120;

/**
 * Fail-closed: only these roles may read or write the internal contract fields
 * (amountCents, counterpartNotes, startsAt, endsAt). Any other role — including
 * one added later — gets the restricted view.
 */
export function hasFullSponsorAccess(role: unknown): boolean {
  return isAdminOrAbove(role);
}

function toPublicSponsor(s: Sponsor): PublicSponsorDto {
  return {
    id: s.id,
    name: s.name,
    logoUrl: s.logoUrl,
    websiteUrl: s.websiteUrl,
    tier: s.tier,
    order: s.order,
  };
}

function toRestrictedSponsor(s: Sponsor) {
  return {
    ...toPublicSponsor(s),
    active: s.active,
    createdAt: s.createdAt,
    updatedAt: s.updatedAt,
  };
}

function hasInternalFields(dto: Partial<UpsertSponsorDto>): boolean {
  return SPONSOR_INTERNAL_FIELDS.some(
    (field) => Object.prototype.hasOwnProperty.call(dto, field) && dto[field] !== undefined,
  );
}

/** undefined = not sent (keep), null = clear, string = ISO date (validated by the DTO). */
function parseOptionalDate(value: string | null | undefined): Date | null | undefined {
  if (value === undefined) return undefined;
  if (value === null) return null;
  return new Date(value);
}

@Injectable()
export class SponsorsService {
  private readonly logger = new Logger(SponsorsService.name);

  constructor(
    @InjectRepository(Sponsor)
    private readonly sponsors: Repository<Sponsor>,
    @Inject(RedisService) private readonly redis: RedisService,
  ) {}

  async listPublic(): Promise<PublicSponsorDto[]> {
    const cached = await cacheGet<PublicSponsorDto[]>(this.redis, this.logger, CACHE_KEY);
    if (cached) return cached;

    const rows = await this.sponsors.find({
      where: { active: true },
      order: { order: "ASC", name: "ASC" },
    });
    const payload = rows.map(toPublicSponsor);
    await cacheSet(this.redis, this.logger, CACHE_KEY, payload, CACHE_TTL);
    return payload;
  }

  async listAdmin(role: UserRole) {
    const rows = await this.sponsors.find({ order: { order: "ASC", name: "ASC" } });
    return hasFullSponsorAccess(role) ? rows : rows.map(toRestrictedSponsor);
  }

  async getAdmin(id: string, role: UserRole) {
    const row = await this.sponsors.findOneBy({ id });
    if (!row) throw new NotFoundException("Patrocinador não encontrado");
    return hasFullSponsorAccess(role) ? row : toRestrictedSponsor(row);
  }

  async create(dto: UpsertSponsorDto, role: UserRole) {
    this.assertCanWrite(dto, role, "definir");
    const data = this.toEntityData(dto, role);
    this.assertDateRange(data.startsAt ?? null, data.endsAt ?? null);
    const order = data.order ?? (await nextSortOrder(this.sponsors, "order"));
    const saved = await this.sponsors.save(this.sponsors.create({ ...data, order }));
    await this.invalidate();
    return hasFullSponsorAccess(role) ? saved : toRestrictedSponsor(saved);
  }

  async update(id: string, dto: UpsertSponsorDto, role: UserRole) {
    const existing = await this.sponsors.findOneBy({ id });
    if (!existing) throw new NotFoundException("Patrocinador não encontrado");
    this.assertCanWrite(dto, role, "alterar");

    const data = stripUndefined(this.toEntityData(dto, role));
    // Validate the range the row will end up with (a PUT may send only one of the dates).
    this.assertDateRange(
      data.startsAt !== undefined ? data.startsAt : existing.startsAt,
      data.endsAt !== undefined ? data.endsAt : existing.endsAt,
    );
    const saved = await this.sponsors.save(Object.assign(existing, data));
    await this.invalidate();
    return hasFullSponsorAccess(role) ? saved : toRestrictedSponsor(saved);
  }

  async remove(id: string) {
    const existing = await this.sponsors.findOneBy({ id });
    if (!existing) throw new NotFoundException("Patrocinador não encontrado");
    await this.sponsors.remove(existing);
    await this.invalidate();
    return { ok: true };
  }

  /** Pure helper for unit tests — public DTO never includes internal fields. */
  static toPublic(s: Sponsor): PublicSponsorDto {
    return toPublicSponsor(s);
  }

  private assertCanWrite(dto: UpsertSponsorDto, role: UserRole, verb: string) {
    if (!hasFullSponsorAccess(role) && hasInternalFields(dto)) {
      throw new ForbiddenException(
        `Sem permissão para ${verb} campos internos de patrocínios (valor, notas, datas).`,
      );
    }
  }

  private assertDateRange(startsAt: Date | null | undefined, endsAt: Date | null | undefined) {
    if (startsAt && endsAt && endsAt.getTime() < startsAt.getTime()) {
      throw new BadRequestException(
        "A data de fim do patrocínio tem de ser igual ou posterior à data de início.",
      );
    }
  }

  private toEntityData(dto: UpsertSponsorDto, role: UserRole): Partial<Sponsor> {
    const cleaned = stripUndefined(dto) as Partial<UpsertSponsorDto>;
    if (!hasFullSponsorAccess(role)) {
      for (const field of SPONSOR_INTERNAL_FIELDS) delete cleaned[field];
    }
    const { startsAt, endsAt, ...rest } = cleaned;
    const result: Partial<Sponsor> = { ...rest };
    const start = parseOptionalDate(startsAt);
    const end = parseOptionalDate(endsAt);
    if (start !== undefined) result.startsAt = start;
    if (end !== undefined) result.endsAt = end;
    return result;
  }

  private async invalidate() {
    await cacheDel(this.redis, this.logger, CACHE_KEY);
  }
}
