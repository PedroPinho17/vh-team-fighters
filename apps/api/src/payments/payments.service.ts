import {
  BadRequestException,
  Inject,
  Injectable,
  Logger,
  NotFoundException,
  Optional,
} from "@nestjs/common";
import { InjectQueue } from "@nestjs/bullmq";
import { InjectDataSource, InjectRepository } from "@nestjs/typeorm";
import { Queue } from "bullmq";
import { DataSource, Repository } from "typeorm";
import { Charge, ChargeKind, ChargeStatus, Payment, PaymentMethod } from "@vh/database";
import { AuditService } from "../billing/audit.service";
import {
  chargeStatusFromPaid,
  formatEurosCsv,
  parsePaidAt,
  remainingCents,
} from "../billing/billing.utils";
import { parseChargeKindFilter } from "../billing/billing.utils";
import {
  assertBillingEnabled,
  assertKindModule,
  enabledChargeKinds,
} from "../billing/module-access";
import { escapeLike, parsePagination } from "../billing/pagination";
import { enqueueReceiptJob } from "../billing/receipt-queue";
import { ModulesService } from "../modules/modules.service";
import { EMAIL_REMINDERS_QUEUE } from "../reminders/reminders.constants";
import type { UpdatePaymentDto } from "./payments.dto";

export type PaymentFilters = {
  chargeId?: string;
  memberId?: string;
  method?: string;
  kind?: string;
  from?: string;
  to?: string;
  search?: string;
  page?: string | number;
  limit?: string | number;
};

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

@Injectable()
export class PaymentsService {
  private readonly logger = new Logger(PaymentsService.name);

  constructor(
    @InjectRepository(Payment) private readonly payments: Repository<Payment>,
    @InjectDataSource() private readonly dataSource: DataSource,
    @Inject(ModulesService) private readonly modules: ModulesService,
    @Inject(AuditService) private readonly audit: AuditService,
    @Optional() @InjectQueue(EMAIL_REMINDERS_QUEUE) private readonly queue?: Queue,
  ) {}

  async list(filters: PaymentFilters) {
    const { payments: paymentsOn, membership } = await assertBillingEnabled(this.modules);
    const { page, limit, skip } = parsePagination(filters.page, filters.limit);

    if (filters.method && !(Object.values(PaymentMethod) as string[]).includes(filters.method)) {
      throw new BadRequestException("Filtro «method» inválido.");
    }
    for (const [label, value] of [
      ["from", filters.from],
      ["to", filters.to],
    ] as const) {
      if (value && !DATE_RE.test(value)) {
        throw new BadRequestException(`Filtro «${label}» inválido (use AAAA-MM-DD).`);
      }
    }

    // Validate kind before building the query (fail-fast 400; same order as method/dates).
    let kindFilter: ChargeKind | null = null;
    let kinds: ChargeKind[] = [];
    if (filters.kind) {
      try {
        kindFilter = parseChargeKindFilter(filters.kind);
      } catch {
        throw new BadRequestException(
          "Filtro «kind» inválido (REGISTRATION, MONTHLY, MEMBERSHIP ou TRAINING).",
        );
      }
      await assertKindModule(this.modules, kindFilter);
    } else {
      kinds = enabledChargeKinds({ payments: paymentsOn, membership });
    }

    const qb = this.payments
      .createQueryBuilder("p")
      .leftJoinAndSelect("p.member", "m")
      .leftJoinAndSelect("p.charge", "c")
      .leftJoinAndSelect("c.plan", "pl");

    if (kindFilter) {
      qb.andWhere("c.kind = :kind", { kind: kindFilter });
    } else {
      qb.andWhere("c.kind IN (:...kinds)", { kinds });
    }
    if (filters.chargeId) qb.andWhere("p.chargeId = :chargeId", { chargeId: filters.chargeId });
    if (filters.memberId) qb.andWhere("p.memberId = :memberId", { memberId: filters.memberId });
    if (filters.method) qb.andWhere("p.method = :method", { method: filters.method });
    if (filters.from) qb.andWhere("p.paidAt >= :from", { from: `${filters.from}T00:00:00.000Z` });
    if (filters.to) qb.andWhere("p.paidAt < :to", { to: nextDay(filters.to) });
    const search = filters.search?.trim();
    if (search) {
      qb.andWhere(
        `(m.fullName ILIKE :q ESCAPE '\\' OR p.reference ILIKE :q ESCAPE '\\')`,
        { q: `%${escapeLike(search)}%` },
      );
    }
    qb.orderBy("p.paidAt", "DESC").addOrderBy("p.id", "ASC").skip(skip).take(limit);

    const [rows, total] = await qb.getManyAndCount();
    return {
      items: rows.map((p) => ({
        id: p.id,
        chargeId: p.chargeId,
        memberId: p.memberId,
        amountCents: p.amountCents,
        method: p.method,
        paidAt: p.paidAt,
        reference: p.reference,
        notes: p.notes,
        recordedByUserId: p.recordedByUserId,
        createdAt: p.createdAt,
        member: p.member ? { id: p.member.id, fullName: p.member.fullName } : null,
        charge: p.charge
          ? {
              id: p.charge.id,
              kind: p.charge.kind,
              period: p.charge.period,
              amountCents: p.charge.amountCents,
              status: p.charge.status,
              dueDate: p.charge.dueDate,
              planName: p.charge.plan?.name ?? null,
            }
          : null,
      })),
      total,
      page,
      limit,
    };
  }

  /**
   * Edit paidAt / method / amount (and reference / notes) of a payment. Same locking as
   * recordPayment / voidPayment: the charge row is locked FOR UPDATE, then the payment is
   * re-read, so concurrent mutations on the same charge are serialised. An amount change
   * recomputes the charge status in the same transaction (a WAIVED charge keeps its status,
   * as in voidPayment). Payment.memberId is re-pinned to Charge.memberId. The receipt is
   * queued only after commit.
   */
  async updatePayment(
    id: string,
    dto: UpdatePaymentDto,
    actor: { id?: string | null; role?: string | null } = {},
  ) {
    if (
      dto.paidAt === undefined &&
      dto.method === undefined &&
      dto.amountCents === undefined &&
      dto.reference === undefined &&
      dto.notes === undefined
    ) {
      throw new BadRequestException("Indica o que alterar no pagamento.");
    }
    const paidAt = dto.paidAt ? parsePaidAt(dto.paidAt) : undefined;

    const result = await this.dataSource.transaction(async (manager) => {
      const paymentRepo = manager.getRepository(Payment);
      const chargeRepo = manager.getRepository(Charge);

      const found = await paymentRepo.findOneBy({ id });
      if (!found) throw new NotFoundException("Pagamento não encontrado");

      const charge = await chargeRepo
        .createQueryBuilder("c")
        .setLock("pessimistic_write")
        .where("c.id = :id", { id: found.chargeId })
        .getOne();
      if (!charge) throw new NotFoundException("Cobrança não encontrada");
      await assertKindModule(this.modules, charge.kind);

      // Re-read under the lock (a concurrent void may have won the race).
      const payment = await paymentRepo.findOneBy({ id });
      if (!payment) throw new NotFoundException("Pagamento não encontrado");

      const before = {
        amountCents: payment.amountCents,
        method: payment.method,
        paidAt: payment.paidAt,
      };

      const raw = await paymentRepo
        .createQueryBuilder("p")
        .select("COALESCE(SUM(p.amountCents), 0)", "sum")
        .where("p.chargeId = :chargeId", { chargeId: charge.id })
        .andWhere("p.id <> :id", { id: payment.id })
        .getRawOne<{ sum: string }>();
      const othersCents = Number(raw?.sum ?? 0);

      const amountCents = dto.amountCents ?? payment.amountCents;
      if (othersCents + amountCents > charge.amountCents) {
        throw new BadRequestException(
          `O valor excede o montante da cobrança (máx. ${formatEurosCsv(
            Math.max(0, charge.amountCents - othersCents),
          )} €).`,
        );
      }

      payment.amountCents = amountCents;
      if (dto.method !== undefined) payment.method = dto.method;
      if (paidAt) payment.paidAt = paidAt;
      if (dto.reference !== undefined) payment.reference = dto.reference;
      if (dto.notes !== undefined) payment.notes = dto.notes;
      // Never let it drift: the composite FK (chargeId, memberId) enforces this too.
      payment.memberId = charge.memberId;
      const saved = await paymentRepo.save(payment);

      const paidCents = othersCents + amountCents;
      if (charge.status !== ChargeStatus.WAIVED) {
        const next = chargeStatusFromPaid(charge.amountCents, paidCents);
        if (next !== charge.status) {
          charge.status = next;
          await chargeRepo.save(charge);
        }
      }
      // Same transaction: a failed audit write rolls the edit back.
      await this.audit.record(
        {
          actorUserId: actor.id ?? null,
          actorRole: actor.role ?? null,
          action: "PAYMENT_UPDATED",
          entityType: "Payment",
          entityId: id,
          metadata: {
            chargeId: charge.id,
            memberId: charge.memberId,
            before,
            after: {
              amountCents: saved.amountCents,
              method: saved.method,
              paidAt: saved.paidAt,
            },
            chargeStatus: charge.status,
          },
        },
        manager,
      );
      return { payment: saved, charge, paidCents, amountChanged: before.amountCents !== amountCents };
    });

    // Side effect after commit. The worker skips a receipt already SENT for this payment,
    // so an edit never produces a second email; it only covers a receipt never sent.
    if (result.amountChanged) {
      await enqueueReceiptJob(
        { queue: this.queue, modules: this.modules, logger: this.logger },
        result.charge.id,
        result.payment.id,
      );
    }

    return {
      payment: result.payment,
      charge: {
        id: result.charge.id,
        status: result.charge.status,
        amountCents: result.charge.amountCents,
        paidCents: result.paidCents,
        remainingCents: remainingCents(result.charge.amountCents, result.paidCents),
      },
    };
  }

  /** Void (delete) a payment and recompute the status of its charge. */
  async voidPayment(id: string, actor: { id?: string | null; role?: string | null } = {}) {
    const result = await this.dataSource.transaction(async (manager) => {
      const paymentRepo = manager.getRepository(Payment);
      const chargeRepo = manager.getRepository(Charge);

      // 1. Find which charge to lock.
      const found = await paymentRepo.findOneBy({ id });
      if (!found) throw new NotFoundException("Pagamento não encontrado");

      // 2. Lock the charge: every payment mutation on it is now serialised.
      const charge = await chargeRepo
        .createQueryBuilder("c")
        .setLock("pessimistic_write")
        .where("c.id = :id", { id: found.chargeId })
        .getOne();
      if (!charge) throw new NotFoundException("Cobrança não encontrada");
      await assertKindModule(this.modules, charge.kind);

      // 3. Re-read under the lock: a concurrent void that won the race already deleted
      //    it, so this one is a 404 (no second delete, no duplicate audit entry).
      const payment = await paymentRepo.findOneBy({ id });
      if (!payment) throw new NotFoundException("Pagamento não encontrado");

      await paymentRepo.delete({ id: payment.id });

      const raw = await paymentRepo
        .createQueryBuilder("p")
        .select("COALESCE(SUM(p.amountCents), 0)", "sum")
        .where("p.chargeId = :chargeId", { chargeId: charge.id })
        .getRawOne<{ sum: string }>();
      const paidCents = Number(raw?.sum ?? 0);

      if (charge.status !== ChargeStatus.WAIVED) {
        charge.status = chargeStatusFromPaid(charge.amountCents, paidCents);
        await chargeRepo.save(charge);
      }
      // Same transaction as the delete: both commit or neither does.
      await this.audit.record(
        {
          actorUserId: actor.id ?? null,
          actorRole: actor.role ?? null,
          action: "PAYMENT_VOIDED",
          entityType: "Payment",
          entityId: id,
          metadata: {
            chargeId: charge.id,
            memberId: payment.memberId,
            amountCents: payment.amountCents,
            method: payment.method,
            chargeStatus: charge.status,
          },
        },
        manager,
      );
      return { payment, charge, paidCents };
    });

    return {
      ok: true,
      charge: {
        id: result.charge.id,
        status: result.charge.status,
        amountCents: result.charge.amountCents,
        paidCents: result.paidCents,
        remainingCents: remainingCents(result.charge.amountCents, result.paidCents),
      },
    };
  }
}

function nextDay(date: string): string {
  const d = new Date(`${date}T00:00:00.000Z`);
  d.setUTCDate(d.getUTCDate() + 1);
  return d.toISOString();
}
