import {
  BadRequestException,
  HttpException,
  HttpStatus,
  Injectable,
  Logger,
  NotFoundException,
  ConflictException,
  OnModuleInit,
} from "@nestjs/common";
import { InjectQueue } from "@nestjs/bullmq";
import { InjectDataSource, InjectRepository } from "@nestjs/typeorm";
import { Queue } from "bullmq";
import { DataSource, Repository } from "typeorm";
import { Enrollment, EnrollmentStatus, Member } from "@vh/database";
import { RedisService } from "../redis/redis.service";
import {
  AdminCreateEnrollmentDto,
  AdminUpdateEnrollmentDto,
  CreateEnrollmentDto,
  UpdateEnrollmentStatusDto,
} from "./enrollments.dto";
import { AuditService, type AuditInput } from "../billing/audit.service";
import { ENROLLMENT_QUEUE } from "./enrollment.processor";
import { RedisRateLimiter } from "../common/rate-limit";
import { parsePagination } from "../billing/pagination";

export type EnrollmentActor = { id?: string | null; role?: string | null };

export const ENROLLMENT_HAS_MEMBER_MESSAGE =
  "Esta inscrição já foi convertida em atleta/sócio. Usa a eliminação RGPD em vez de apagar.";

@Injectable()
export class EnrollmentsService implements OnModuleInit {
  private readonly logger = new Logger(EnrollmentsService.name);
  private limiter!: RedisRateLimiter;

  constructor(
    @InjectRepository(Enrollment)
    private readonly enrollments: Repository<Enrollment>,
    private readonly redis: RedisService,
    @InjectQueue(ENROLLMENT_QUEUE) private readonly queue: Queue,
    private readonly audit: AuditService,
    @InjectRepository(Member)
    private readonly members: Repository<Member>,
    @InjectDataSource() private readonly dataSource: DataSource,
  ) {}

  onModuleInit() {
    this.limiter = new RedisRateLimiter(
      this.redis.client,
      5,
      15 * 60 * 1000,
      "rl:enroll",
    );
  }

  async create(dto: CreateEnrollmentDto, ip: string) {
    if (dto.website?.trim()) {
      return { ok: true, id: "ignored" };
    }
    if (!(await this.limiter.allow(ip))) {
      throw new HttpException(
        "Demasiados pedidos. Tenta mais tarde.",
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }

    const enrollment = await this.enrollments.save(
      this.enrollments.create({
        name: dto.name,
        email: dto.email,
        phone: dto.phone,
        message: dto.message,
        privacyConsent: true,
        consentAt: new Date(),
      }),
    );
    await this.enqueueEmail(enrollment.id);
    return { ok: true, id: enrollment.id };
  }

  /**
   * Non-erased enrollments, newest first, each with `convertedMemberId`: the Member
   * created from it by convert-to-athlete, or null. One query (LEFT JOIN on the unique
   * Member.enrollmentId), so the admin never has to scan the members list for it.
   */
  /** One page of non-erased requests, newest first (`?page=&limit=`, at most 100 per page). */
  /** Requests still to handle (new, sent or failed email; not erased): the backoffice menu badge. */
  async pendingCount(): Promise<{ count: number }> {
    const count = await this.enrollments
      .createQueryBuilder("e")
      .where("e.erasedAt IS NULL")
      .andWhere("e.status <> :handled", { handled: EnrollmentStatus.HANDLED })
      .getCount();
    return { count };
  }

  async listAdmin(rawPage?: string, rawLimit?: string) {
    const { page, limit, skip } = parsePagination(rawPage, rawLimit);
    const base = this.enrollments.createQueryBuilder("e").where("e.erasedAt IS NULL");
    const [total, { entities, raw }] = await Promise.all([
      base.clone().getCount(),
      base
        .clone()
        // Member.enrollmentId is unique: the join never multiplies rows, so offset/limit is exact.
        .leftJoin(Member, "mem", "mem.enrollmentId = e.id")
        .addSelect("mem.id", "convertedMemberId")
        .orderBy("e.createdAt", "DESC")
        .addOrderBy("e.id", "ASC")
        .offset(skip)
        .limit(limit)
        .getRawAndEntities<{ e_id: string; convertedMemberId: string | null }>(),
    ]);
    const converted = new Map(raw.map((r) => [r.e_id, r.convertedMemberId ?? null]));
    const items: Array<Enrollment & { convertedMemberId: string | null }> = entities.map((e) =>
      Object.assign(e, { convertedMemberId: converted.get(e.id) ?? null }),
    );
    return { items, total, page, limit };
  }

  /** One non-erased enrollment with `convertedMemberId` (same shape as a list row). */
  async getById(id: string): Promise<Enrollment & { convertedMemberId: string | null }> {
    const { entities, raw } = await this.enrollments
      .createQueryBuilder("e")
      .leftJoin(Member, "mem", "mem.enrollmentId = e.id")
      .addSelect("mem.id", "convertedMemberId")
      .where("e.id = :id", { id })
      .andWhere("e.erasedAt IS NULL")
      .getRawAndEntities<{ e_id: string; convertedMemberId: string | null }>();
    const entity = entities[0];
    if (!entity) throw new NotFoundException("Inscrição não encontrada");
    return Object.assign(entity, { convertedMemberId: raw[0]?.convertedMemberId ?? null });
  }

  /** Admin-entered enrollment: no honeypot, rate limit or captcha; consent is confirmed by the admin. */
  async createAdmin(dto: AdminCreateEnrollmentDto, actor: EnrollmentActor = {}) {
    const enrollment = await this.enrollments.save(
      this.enrollments.create({
        name: dto.name,
        email: dto.email,
        phone: dto.phone,
        message: dto.message,
        privacyConsent: true,
        consentAt: new Date(),
        status: EnrollmentStatus.NEW,
      }),
    );
    try {
      await this.enqueueEmail(enrollment.id);
    } catch (error) {
      // Same product behaviour as the public flow: the row is already saved; a queue blip must not 500.
      this.logger.warn(
        `Falha ao enfileirar email da inscrição ${enrollment.id}: ${error instanceof Error ? error.name : "erro"}`,
      );
    }
    await this.safeAudit({
      actorUserId: actor.id ?? null,
      actorRole: actor.role ?? null,
      action: "ENROLLMENT_CREATED",
      entityType: "Enrollment",
      entityId: enrollment.id,
    });
    return this.getById(enrollment.id);
  }

  /** Contact fields only (`message` acts as notes). Never touches status. */
  async updateAdmin(id: string, dto: AdminUpdateEnrollmentDto, actor: EnrollmentActor = {}) {
    const existing = await this.requireActive(id);
    const changed: string[] = [];
    if (dto.name !== undefined) {
      existing.name = dto.name.trim();
      changed.push("name");
    }
    if (dto.email !== undefined) {
      existing.email = dto.email.trim();
      changed.push("email");
    }
    if (dto.phone !== undefined) {
      existing.phone = dto.phone?.trim() || null;
      changed.push("phone");
    }
    if (dto.message !== undefined) {
      existing.message = dto.message?.trim() || null;
      changed.push("message");
    }
    if (changed.length) {
      await this.enrollments.save(existing);
      await this.safeAudit({
        actorUserId: actor.id ?? null,
        actorRole: actor.role ?? null,
        action: "ENROLLMENT_UPDATED",
        entityType: "Enrollment",
        entityId: id,
        metadata: { fields: changed },
      });
    }
    return this.getById(id);
  }

  /** Hard delete, refused (409) when a Member was created from it: use GDPR erase instead. */
  async removeAdmin(id: string, actor: EnrollmentActor = {}) {
    await this.dataSource.transaction(async (manager) => {
      const enrollments = manager.getRepository(Enrollment);
      const existing = await enrollments
        .createQueryBuilder("e")
        .setLock("pessimistic_write")
        .where("e.id = :id", { id })
        .getOne();
      if (!existing || existing.erasedAt) {
        throw new NotFoundException("Inscrição não encontrada");
      }
      if (await manager.getRepository(Member).existsBy({ enrollmentId: id })) {
        throw new ConflictException(ENROLLMENT_HAS_MEMBER_MESSAGE);
      }
      await enrollments.delete({ id: existing.id });
    });
    await this.safeAudit({
      actorUserId: actor.id ?? null,
      actorRole: actor.role ?? null,
      action: "ENROLLMENT_DELETED",
      entityType: "Enrollment",
      entityId: id,
    });
    return { ok: true };
  }

  async updateStatus(id: string, dto: UpdateEnrollmentStatusDto) {
    const existing = await this.requireActive(id);
    existing.status = dto.status as EnrollmentStatus;
    return this.enrollments.save(existing);
  }

  async retryEmail(id: string) {
    const existing = await this.requireActive(id);
    if (existing.status === EnrollmentStatus.HANDLED) {
      throw new BadRequestException("Inscrição já tratada");
    }
    existing.status = EnrollmentStatus.NEW;
    await this.enrollments.save(existing);
    await this.enqueueEmail(id);
    return { ok: true };
  }

  async exportGdpr(id: string) {
    const enrollment = await this.requireActive(id);
    return {
      format: "vh-enrollment-gdpr-v1",
      exportedAt: new Date().toISOString(),
      enrollment: {
        id: enrollment.id,
        name: enrollment.name,
        email: enrollment.email,
        phone: enrollment.phone,
        message: enrollment.message,
        status: enrollment.status,
        privacyConsent: enrollment.privacyConsent,
        consentAt: enrollment.consentAt,
        createdAt: enrollment.createdAt,
        updatedAt: enrollment.updatedAt,
      },
    };
  }

  /**
   * GDPR erase: personal fields are overwritten and the row stays as an empty shell.
   * The audit entry proves the request was carried out; it holds only the id, never
   * the erased data.
   */
  async eraseGdpr(id: string, actor: EnrollmentActor = {}) {
    const existing = await this.requireActive(id);
    existing.name = "Apagado (RGPD)";
    existing.email = `erased-${existing.id}@anon.vh.local`;
    existing.phone = null;
    existing.message = null;
    existing.privacyConsent = false;
    existing.consentAt = null;
    existing.status = EnrollmentStatus.HANDLED;
    existing.erasedAt = new Date();
    await this.enrollments.save(existing);
    await this.safeAudit({
      actorUserId: actor.id ?? null,
      actorRole: actor.role ?? null,
      action: "ENROLLMENT_GDPR_ERASE",
      entityType: "Enrollment",
      entityId: existing.id,
    });
    return { ok: true };
  }

  private async requireActive(id: string) {
    const existing = await this.enrollments.findOneBy({ id });
    if (!existing || existing.erasedAt) {
      throw new NotFoundException("Inscrição não encontrada");
    }
    return existing;
  }

  /** Audit is informative here: a failed write must not fail the saved change. */
  private async safeAudit(input: AuditInput) {
    try {
      await this.audit.record(input);
    } catch (error) {
      this.logger.warn(
        `Falha ao registar auditoria ${input.action}: ${error instanceof Error ? error.name : "erro"}`,
      );
    }
  }

  private async enqueueEmail(enrollmentId: string) {
    await this.queue.add(
      "send",
      { enrollmentId },
      {
        attempts: 5,
        backoff: { type: "exponential", delay: 3000 },
        removeOnComplete: 100,
        removeOnFail: 200,
      },
    );
  }
}
