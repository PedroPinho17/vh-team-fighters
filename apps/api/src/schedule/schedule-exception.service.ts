import {
  BadRequestException,
  Inject,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import { InjectRepository } from "@nestjs/typeorm";
import { Repository } from "typeorm";
import { ScheduleException, ScheduleExceptionKind } from "@vh/database";
import type { SessionUser } from "../auth/auth.guard";
import { AuditService } from "../billing/audit.service";
import { RedisService } from "../redis/redis.service";
import { stripUndefined } from "../common/strip-undefined";
import { UpsertScheduleExceptionDto } from "./schedule-exception.dto";

const PUBLIC_CACHE_PREFIX = "public:schedule-exceptions:";

export const EXCEPTION_DATE_ORDER =
  "A data de fim tem de ser igual ou posterior à data de início.";
export const EXCEPTION_TIME_ORDER =
  "A hora de fim tem de ser depois da hora de início.";
export const EXCEPTION_TIME_PAIR =
  "Indica a hora de início e a hora de fim do horário especial, ou deixa ambas em branco.";
export const EXCEPTION_RANGE_ORDER =
  "O intervalo «até» tem de ser igual ou posterior a «de».";

@Injectable()
export class ScheduleExceptionService {
  constructor(
    @InjectRepository(ScheduleException)
    private readonly exceptions: Repository<ScheduleException>,
    @Inject(AuditService) private readonly audit: AuditService,
    @Inject(RedisService) private readonly redis: RedisService,
  ) {}

  listAdmin(): Promise<ScheduleException[]> {
    return this.exceptions.find({ order: { startDate: "ASC", endDate: "ASC" } });
  }

  async get(id: string): Promise<ScheduleException> {
    const row = await this.exceptions.findOneBy({ id });
    if (!row) throw new NotFoundException();
    return row;
  }

  /**
   * Published exceptions that overlap `[from, to]` (inclusive ISO dates).
   * Cache key includes the range so home + /horarios can share short TTLs.
   */
  async listPublic(from: string, to: string): Promise<ScheduleException[]> {
    this.assertRangeOrder(from, to);
    const cacheKey = `${PUBLIC_CACHE_PREFIX}${from}:${to}`;
    const cached = await this.redis.getJson<ScheduleException[]>(cacheKey);
    if (cached) return cached;

    const rows = await this.exceptions
      .createQueryBuilder("e")
      .where("e.published = true")
      .andWhere("e.startDate <= :to", { to })
      .andWhere("e.endDate >= :from", { from })
      .orderBy("e.startDate", "ASC")
      .addOrderBy("e.endDate", "ASC")
      .getMany();

    await this.redis.setJson(cacheKey, rows, 120);
    return rows;
  }

  async create(
    dto: UpsertScheduleExceptionDto,
    actor: SessionUser,
  ): Promise<ScheduleException> {
    const normalized = this.normalize(dto);
    const created = this.exceptions.create(normalized);
    const saved = await this.exceptions.save(created);
    await this.audit.record({
      actorUserId: actor.id,
      actorRole: actor.role,
      action: "SCHEDULE_EXCEPTION_CREATED",
      entityType: "ScheduleException",
      entityId: saved.id,
      metadata: {
        kind: saved.kind,
        startDate: saved.startDate,
        endDate: saved.endDate,
        title: saved.title,
      },
    });
    await this.invalidatePublic();
    return saved;
  }

  async update(
    id: string,
    dto: UpsertScheduleExceptionDto,
    actor: SessionUser,
  ): Promise<ScheduleException> {
    const row = await this.get(id);
    const normalized = this.normalize(dto);
    Object.assign(row, stripUndefined(normalized));
    const saved = await this.exceptions.save(row);
    await this.audit.record({
      actorUserId: actor.id,
      actorRole: actor.role,
      action: "SCHEDULE_EXCEPTION_UPDATED",
      entityType: "ScheduleException",
      entityId: saved.id,
      metadata: {
        kind: saved.kind,
        startDate: saved.startDate,
        endDate: saved.endDate,
        title: saved.title,
      },
    });
    await this.invalidatePublic();
    return saved;
  }

  async remove(id: string, actor: SessionUser): Promise<{ ok: true }> {
    const row = await this.get(id);
    await this.exceptions.remove(row);
    await this.audit.record({
      actorUserId: actor.id,
      actorRole: actor.role,
      action: "SCHEDULE_EXCEPTION_DELETED",
      entityType: "ScheduleException",
      entityId: id,
      metadata: { title: row.title, startDate: row.startDate, endDate: row.endDate },
    });
    await this.invalidatePublic();
    return { ok: true };
  }

  private normalize(dto: UpsertScheduleExceptionDto) {
    const startDate = dto.startDate.trim();
    const endDate = (dto.endDate ?? startDate).trim();
    this.assertDateOrder(startDate, endDate);

    const kind = dto.kind;
    let specialStartTime = dto.specialStartTime ?? null;
    let specialEndTime = dto.specialEndTime ?? null;

    if (kind === ScheduleExceptionKind.CLOSED) {
      specialStartTime = null;
      specialEndTime = null;
    } else {
      const hasStart = Boolean(specialStartTime);
      const hasEnd = Boolean(specialEndTime);
      if (hasStart !== hasEnd) {
        throw new BadRequestException(EXCEPTION_TIME_PAIR);
      }
      if (hasStart && hasEnd) {
        this.assertTimeOrder(specialStartTime!, specialEndTime!);
      }
    }

    return {
      startDate,
      endDate,
      kind,
      title: dto.title.trim(),
      note: dto.note ?? null,
      specialStartTime,
      specialEndTime,
      published: dto.published ?? true,
    };
  }

  private assertDateOrder(start: string, end: string) {
    if (end < start) throw new BadRequestException(EXCEPTION_DATE_ORDER);
  }

  private assertRangeOrder(from: string, to: string) {
    if (to < from) throw new BadRequestException(EXCEPTION_RANGE_ORDER);
  }

  private assertTimeOrder(start: string, end: string) {
    if (end <= start) throw new BadRequestException(EXCEPTION_TIME_ORDER);
  }

  private async invalidatePublic() {
    const keys = await this.redis.client.keys(`${PUBLIC_CACHE_PREFIX}*`);
    if (keys.length) await this.redis.del(...keys);
  }
}
