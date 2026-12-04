import {
  BadRequestException,
  Inject,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import { InjectDataSource, InjectRepository } from "@nestjs/typeorm";
import { DataSource, Repository } from "typeorm";
import { Charge, ChargeStatus, Payment, PaymentMethod, PlanKind } from "@vh/database";
import { AuditService } from "../billing/audit.service";
import { chargeStatusFromPaid, remainingCents } from "../billing/billing.utils";
import { assertBillingEnabled, assertKindModule } from "../billing/module-access";
import { escapeLike, parsePagination } from "../billing/pagination";
import { ModulesService } from "../modules/modules.service";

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
  constructor(
    @InjectRepository(Payment) private readonly payments: Repository<Payment>,
    @InjectDataSource() private readonly dataSource: DataSource,
    @Inject(ModulesService) private readonly modules: ModulesService,
    @Inject(AuditService) private readonly audit: AuditService,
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
    let kindFilter: PlanKind | null = null;
    const kinds: PlanKind[] = [];
    if (filters.kind) {
      if (!(Object.values(PlanKind) as string[]).includes(filters.kind)) {
        throw new BadRequestException("Filtro «kind» inválido (TRAINING ou MEMBERSHIP).");
      }
      kindFilter = filters.kind as PlanKind;
      await assertKindModule(this.modules, kindFilter);
    } else {
      if (paymentsOn) kinds.push(PlanKind.TRAINING);
      if (membership) kinds.push(PlanKind.MEMBERSHIP);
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
