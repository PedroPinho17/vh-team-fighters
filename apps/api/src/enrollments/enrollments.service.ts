import {
  BadRequestException,
  HttpException,
  HttpStatus,
  Injectable,
  NotFoundException,
  OnModuleInit,
} from "@nestjs/common";
import { InjectQueue } from "@nestjs/bullmq";
import { InjectRepository } from "@nestjs/typeorm";
import { Queue } from "bullmq";
import { Repository } from "typeorm";
import { Enrollment, EnrollmentStatus, Member } from "@vh/database";
import { RedisService } from "../redis/redis.service";
import { CreateEnrollmentDto, UpdateEnrollmentStatusDto } from "./enrollments.dto";
import { ENROLLMENT_QUEUE } from "./enrollment.processor";
import { RedisRateLimiter } from "../common/rate-limit";

@Injectable()
export class EnrollmentsService implements OnModuleInit {
  private limiter!: RedisRateLimiter;

  constructor(
    @InjectRepository(Enrollment)
    private readonly enrollments: Repository<Enrollment>,
    private readonly redis: RedisService,
    @InjectQueue(ENROLLMENT_QUEUE) private readonly queue: Queue,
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
  async listAdmin(): Promise<Array<Enrollment & { convertedMemberId: string | null }>> {
    const { entities, raw } = await this.enrollments
      .createQueryBuilder("e")
      .leftJoin(Member, "mem", "mem.enrollmentId = e.id")
      .addSelect("mem.id", "convertedMemberId")
      .where("e.erasedAt IS NULL")
      .orderBy("e.createdAt", "DESC")
      .getRawAndEntities<{ e_id: string; convertedMemberId: string | null }>();
    const converted = new Map(raw.map((r) => [r.e_id, r.convertedMemberId ?? null]));
    return entities.map((e) =>
      Object.assign(e, { convertedMemberId: converted.get(e.id) ?? null }),
    );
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

  async eraseGdpr(id: string) {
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
    return { ok: true };
  }

  private async requireActive(id: string) {
    const existing = await this.enrollments.findOneBy({ id });
    if (!existing || existing.erasedAt) {
      throw new NotFoundException("Inscrição não encontrada");
    }
    return existing;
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
