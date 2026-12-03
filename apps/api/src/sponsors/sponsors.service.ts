import {
  ForbiddenException,
  Inject,
  Injectable,
  Logger,
  NotFoundException,
} from "@nestjs/common";
import { InjectRepository } from "@nestjs/typeorm";
import { Repository } from "typeorm";
import { Sponsor, UserRole } from "@vh/database";
import { RedisService } from "../redis/redis.service";
import { stripUndefined } from "../common/strip-undefined";
import { cacheDel, cacheGet, cacheSet } from "../common/redis-cache";
import {
  PublicSponsorDto,
  SPONSOR_INTERNAL_FIELDS,
  UpsertSponsorDto,
} from "./sponsors.dto";

const CACHE_KEY = "public:sponsors";
const CACHE_TTL = 120;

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

function toEditorSponsor(s: Sponsor) {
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

function parseOptionalDate(value: string | null | undefined): Date | null | undefined {
  if (value === undefined) return undefined;
  if (value === null || value === "") return null;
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
    if (role === UserRole.EDITOR) {
      return rows.map(toEditorSponsor);
    }
    return rows;
  }

  async create(dto: UpsertSponsorDto, role: UserRole) {
    if (role === UserRole.EDITOR && hasInternalFields(dto)) {
      throw new ForbiddenException(
        "Editores não podem definir campos internos de patrocínios.",
      );
    }
    const data = this.normalizeDto(dto, role);
    const saved = await this.sponsors.save(this.sponsors.create(data));
    await this.invalidate();
    return role === UserRole.EDITOR ? toEditorSponsor(saved) : saved;
  }

  async update(id: string, dto: UpsertSponsorDto, role: UserRole) {
    const existing = await this.sponsors.findOneBy({ id });
    if (!existing) throw new NotFoundException("Patrocinador não encontrado");

    if (role === UserRole.EDITOR && hasInternalFields(dto)) {
      throw new ForbiddenException(
        "Editores não podem alterar campos internos de patrocínios.",
      );
    }

    const data = this.normalizeDto(dto, role);
    const saved = await this.sponsors.save(Object.assign(existing, stripUndefined(data)));
    await this.invalidate();
    return role === UserRole.EDITOR ? toEditorSponsor(saved) : saved;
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

  private normalizeDto(dto: UpsertSponsorDto, role: UserRole): Partial<Sponsor> {
    const cleaned = stripUndefined(dto) as Partial<UpsertSponsorDto>;
    if (role === UserRole.EDITOR) {
      for (const field of SPONSOR_INTERNAL_FIELDS) {
        delete cleaned[field];
      }
    }
    const result: Partial<Sponsor> = { ...cleaned } as Partial<Sponsor>;
    if (Object.prototype.hasOwnProperty.call(cleaned, "startsAt")) {
      result.startsAt = parseOptionalDate(cleaned.startsAt ?? null) ?? null;
    }
    if (Object.prototype.hasOwnProperty.call(cleaned, "endsAt")) {
      result.endsAt = parseOptionalDate(cleaned.endsAt ?? null) ?? null;
    }
    return result;
  }

  private async invalidate() {
    await cacheDel(this.redis, this.logger, CACHE_KEY);
  }
}
