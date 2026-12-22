import {
  BadRequestException,
  ConflictException,
  Inject,
  Injectable,
  Logger,
  NotFoundException,
  Optional,
} from "@nestjs/common";
import { InjectQueue } from "@nestjs/bullmq";
import { InjectDataSource, InjectRepository } from "@nestjs/typeorm";
import { Queue } from "bullmq";
import { DataSource, In, Repository, SelectQueryBuilder } from "typeorm";
import {
  BillingCycle,
  Charge,
  ChargeKind,
  ChargeStatus,
  ChargeWaiverReason,
  Member,
  MemberStatus,
  Payment,
  Plan,
  PlanKind,
} from "@vh/database";
import {
  MAX_CHARGE_AMOUNT_CENTS,
  buildCombinedPaymentReminderMessage,
  buildWhatsAppReminderUrl,
  getBrandConfig,
} from "@vh/shared";
import { AuditService } from "../billing/audit.service";
import { BillingAutomationService } from "../billing/billing-automation.service";
import {
  applyChargePeriodFilter,
  chargeKindFromPlan,
  chargeStatusFromPaid,
  dueDateFromPeriod,
  formatEurosCsv,
  formatEurosPlain,
  isChargeOverdue,
  isValidIsoDate,
  newOneOffPeriod,
  overdueBeforeDate,
  parseChargeKindFilter,
  parsePaidAt,
  parsePeriod,
  remainingCents,
  todayLisbonDateString,
} from "../billing/billing.utils";
import {
  assertBillingEnabled,
  assertKindModule,
  enabledChargeKinds,
} from "../billing/module-access";
import { escapeLike, parseBool, parsePagination } from "../billing/pagination";
import { ModulesService } from "../modules/modules.service";
import { enqueueGroupedReceiptJob, enqueueReceiptJob } from "../billing/receipt-queue";
import { EMAIL_REMINDERS_QUEUE } from "../reminders/reminders.constants";

export const OVERRIDE_AMOUNT_MAX_CENTS = MAX_CHARGE_AMOUNT_CENTS;
import {
  CreateOneOffChargeDto,
  GenerateChargesDto,
  RecordPaymentDto,
  UpdateChargeDto,
  WaiveChargeDto,
} from "./charges.dto";
import { PdfBrandService } from "../pdf";
import { buildChargesCsv, renderChargesPdf, type ChargeRow } from "./charges-export";
import { contactsOf } from "../notifications/notification-contacts";

export type Actor = { id?: string | null; role?: string | null };

export type ChargeFilters = {
  period?: string;
  kind?: string;
  status?: string;
  overdueOnly?: string | boolean;
  memberId?: string;
  search?: string;
  page?: string | number;
  limit?: string | number;
};

const UNPAID: ChargeStatus[] = [ChargeStatus.PENDING, ChargeStatus.PARTIAL];
const INSERT_CHUNK = 500;
export const EXPORT_MAX_ROWS = 5000;
export const DELETE_CHARGE_CONFLICT =
  "Esta cobrança tem pagamentos ou já está paga. Usa «Dispensar» em vez de eliminar.";

/** Download name that follows the filter actually applied to the file. */
export function chargesExportFilename(input: {
  format: string;
  period?: string;
  status?: string;
  overdueOnly?: boolean;
  today: string;
}): string {
  const period = input.period?.trim() || input.today.slice(0, 7);
  let slug = "todas";
  if (input.overdueOnly) slug = "em-atraso";
  else if (!input.status || input.status === "all") slug = input.status === "all" ? "todas" : "em-falta";
  else if (input.status === ChargeStatus.PAID) slug = "pagas";
  else if (input.status === ChargeStatus.PENDING) slug = "pendentes";
  else if (input.status === ChargeStatus.PARTIAL) slug = "parciais";
  else if (input.status === ChargeStatus.WAIVED) slug = "isentas";
  else if (
    input.status
      .split(",")
      .map((s) => s.trim())
      .every((s) => s === ChargeStatus.PENDING || s === ChargeStatus.PARTIAL)
  ) {
    slug = "em-falta";
  } else slug = "filtradas";
  return `cobrancas-${slug}-${period}.${input.format}`;
}
/** Which «Enviar notificação» channels can reach the member (same rules as the modal). */
export function contactFlags(
  member: Pick<
    Member,
    "id" | "fullName" | "email" | "guardianEmail" | "phone" | "guardianPhone" | "photoKey"
  >,
): { hasEmail: boolean; hasPhone: boolean } {
  const c = contactsOf({
    id: member.id,
    fullName: member.fullName,
    email: member.email ?? null,
    guardianEmail: member.guardianEmail ?? null,
    phone: member.phone ?? null,
    guardianPhone: member.guardianPhone ?? null,
  });
  return { hasEmail: Boolean(c.email), hasPhone: Boolean(c.phone) };
}

function sumCents(raw: { sum?: string | number | null } | undefined): number {
  return Number(raw?.sum ?? 0);
}

@Injectable()
export class ChargesService {
  private readonly logger = new Logger(ChargesService.name);

  constructor(
    @InjectRepository(Charge) private readonly charges: Repository<Charge>,
    @InjectRepository(Member) private readonly members: Repository<Member>,
    @InjectRepository(Plan) private readonly plans: Repository<Plan>,
    @InjectRepository(Payment) private readonly payments: Repository<Payment>,
    @InjectDataSource() private readonly dataSource: DataSource,
    @Inject(ModulesService) private readonly modules: ModulesService,
    @Inject(AuditService) private readonly audit: AuditService,
    @Inject(BillingAutomationService) private readonly automation: BillingAutomationService,
    @Optional() @InjectQueue(EMAIL_REMINDERS_QUEUE) private readonly queue?: Queue,
    @Optional() @Inject(PdfBrandService) private readonly pdfBrand?: PdfBrandService,
  ) {}

  // ── generate ─────────────────────────────────────────────────────────────

  /** Idempotent: existing (member, kind, period) rows are left untouched. */
  async generate(dto: GenerateChargesDto, actor: Actor = {}) {
    const parsed = parsePeriod(dto.period);
    const isMonthly =
      dto.kind === PlanKind.TRAINING || (dto.kind as string) === ChargeKind.MONTHLY;

    if (isMonthly) {
      await assertKindModule(this.modules, ChargeKind.MONTHLY);
      if (parsed.cycle !== BillingCycle.MONTHLY) {
        throw new BadRequestException("Mensalidades exigem período no formato YYYY-MM.");
      }
      const result = await this.automation.ensureAllMonthlyCharges(parsed.period, actor);
      return { ...result, kind: ChargeKind.MONTHLY };
    }

    await assertKindModule(this.modules, ChargeKind.MEMBERSHIP);
    const planColumn = "membershipPlanId";

    const members = await this.members
      .createQueryBuilder("m")
      .where("m.status = :status", { status: MemberStatus.ACTIVE })
      .andWhere("m.isMember = true")
      .andWhere(`m.${planColumn} IS NOT NULL`)
      .getMany();

    const planIds = [
      ...new Set(
        members
          .map((m) => m.membershipPlanId)
          .filter((v): v is string => !!v),
      ),
    ];
    const plans = planIds.length ? await this.plans.find({ where: { id: In(planIds) } }) : [];
    const planMap = new Map(plans.map((p) => [p.id, p]));

    const rows: Charge[] = [];
    for (const member of members) {
      const planId = member.membershipPlanId;
      const plan = planId ? planMap.get(planId) : undefined;
      if (!plan || !plan.active || plan.kind !== PlanKind.MEMBERSHIP || plan.billingCycle !== parsed.cycle) {
        continue;
      }
      rows.push(
        this.charges.create({
          memberId: member.id,
          planId: plan.id,
          kind: ChargeKind.MEMBERSHIP,
          period: parsed.period,
          suggestedAmountCents: plan.amountCents,
          amountCents: plan.amountCents,
          amountOverridden: false,
          overrideReason: null,
          overriddenByUserId: null,
          dueDate: dueDateFromPeriod(parsed.period, plan.dueDay, plan.billingCycle),
          status: ChargeStatus.PENDING,
          waivedReason: null,
        }),
      );
    }

    const created = await this.dataSource.transaction(async (manager) => {
      let inserted = 0;
      for (let i = 0; i < rows.length; i += INSERT_CHUNK) {
        const chunk = rows.slice(i, i + INSERT_CHUNK);
        const result = await manager
          .createQueryBuilder()
          .insert()
          .into(Charge)
          .values(chunk)
          .orIgnore()
          .returning("id")
          .execute();
        inserted += Array.isArray(result.raw) ? result.raw.length : 0;
      }
      await this.audit.record(
        {
          actorUserId: actor.id ?? null,
          actorRole: actor.role ?? null,
          action: "CHARGES_GENERATED",
          entityType: "Charge",
          metadata: {
            period: parsed.period,
            kind: ChargeKind.MEMBERSHIP,
            created: inserted,
            skipped: rows.length - inserted,
          },
        },
        manager,
      );
      return inserted;
    });
    const skipped = rows.length - created;
    return { period: parsed.period, kind: ChargeKind.MEMBERSHIP, created, skipped };
  }

  async ensureMonthly(period: string | undefined, actor: Actor = {}) {
    await assertKindModule(this.modules, ChargeKind.MONTHLY);
    return this.automation.ensureAllMonthlyCharges(period, actor);
  }

  // ── list / summary ───────────────────────────────────────────────────────

  async list(filters: ChargeFilters) {
    const kinds = await this.accessibleKinds(filters.kind);
    const { page, limit, skip } = parsePagination(filters.page, filters.limit);
    const today = todayLisbonDateString();
    const graceDays = (await this.automation.getSettings())?.graceDaysBeforeOverdue ?? 0;

    const qb = this.buildQuery(filters, kinds, today, graceDays);
    qb.orderBy("c.dueDate", parseBool(filters.overdueOnly) ? "ASC" : "DESC")
      .addOrderBy("m.fullName", "ASC")
      .addOrderBy("c.id", "ASC")
      .skip(skip)
      .take(limit);
    const [charges, total] = await qb.getManyAndCount();
    const items = await this.toRows(charges, today, graceDays);
    return { items, total, page, limit };
  }

  async summary(filters: { period?: string; kind?: string }) {
    const kinds = await this.accessibleKinds(filters.kind);
    const today = todayLisbonDateString();
    const graceDays = (await this.automation.getSettings())?.graceDaysBeforeOverdue ?? 0;
    const overdueBefore = overdueBeforeDate(today, graceDays);
    const paidSql = `COALESCE((SELECT SUM(p."amountCents") FROM "Payment" p WHERE p."chargeId" = c."id"), 0)`;
    const qb = this.charges
      .createQueryBuilder("c")
      .select("c.status", "status")
      .addSelect("COUNT(*)", "count")
      .addSelect("COALESCE(SUM(c.amountCents), 0)", "amountCents")
      .addSelect(`COALESCE(SUM(${paidSql}), 0)`, "paidCents")
      .addSelect(
        `COALESCE(SUM(CASE WHEN c.status IN ('PENDING','PARTIAL') AND c.dueDate < :overdueBefore THEN 1 ELSE 0 END), 0)`,
        "overdueCount",
      )
      .addSelect(
        `COALESCE(SUM(CASE WHEN c.status IN ('PENDING','PARTIAL') AND c.dueDate < :overdueBefore THEN c.amountCents - ${paidSql} ELSE 0 END), 0)`,
        "overdueCents",
      )
      .where("c.kind IN (:...kinds)", { kinds })
      .setParameter("overdueBefore", overdueBefore)
      .groupBy("c.status");
    if (filters.period) applyChargePeriodFilter(qb, filters.period);

    const raw = await qb.getRawMany<{
      status: ChargeStatus;
      count: string;
      amountCents: string;
      paidCents: string;
      overdueCount: string;
      overdueCents: string;
    }>();

    const byStatus = Object.fromEntries(
      Object.values(ChargeStatus).map((s) => [s, { count: 0, amountCents: 0, paidCents: 0 }]),
    ) as Record<ChargeStatus, { count: number; amountCents: number; paidCents: number }>;
    const totals = {
      count: 0,
      amountCents: 0,
      paidCents: 0,
      outstandingCents: 0,
      overdueCount: 0,
      overdueCents: 0,
    };
    for (const r of raw) {
      const entry = {
        count: Number(r.count),
        amountCents: Number(r.amountCents),
        paidCents: Number(r.paidCents),
      };
      byStatus[r.status] = entry;
      totals.count += entry.count;
      if (r.status !== ChargeStatus.WAIVED) {
        totals.amountCents += entry.amountCents;
        totals.paidCents += entry.paidCents;
      }
      if (UNPAID.includes(r.status)) {
        totals.outstandingCents += remainingCents(entry.amountCents, entry.paidCents);
      }
      totals.overdueCount += Number(r.overdueCount);
      totals.overdueCents += Number(r.overdueCents);
    }
    return {
      period: filters.period ?? null,
      kind: filters.kind ?? null,
      totals,
      byStatus,
    };
  }

  // ── waive ────────────────────────────────────────────────────────────────

  /**
   * Same locking as recordPayment: the charge row is locked FOR UPDATE, so a payment
   * cannot be recorded between the "no payments" check and the WAIVED update.
   */
  async waive(id: string, dto: WaiveChargeDto, actor: Actor = {}) {
    return this.dataSource.transaction(async (manager) => {
      const chargeRepo = manager.getRepository(Charge);
      const charge = await chargeRepo
        .createQueryBuilder("c")
        .setLock("pessimistic_write")
        .where("c.id = :id", { id })
        .getOne();
      if (!charge) throw new NotFoundException("Cobrança não encontrada");
      await assertKindModule(this.modules, charge.kind);

      if (charge.status === ChargeStatus.PAID) {
        throw new ConflictException("Não é possível dispensar uma cobrança já paga.");
      }
      const paid = await this.paidFor(manager.getRepository(Payment), id);
      if (paid > 0) {
        throw new ConflictException(
          "Não é possível dispensar uma cobrança com pagamentos registados.",
        );
      }
      charge.status = ChargeStatus.WAIVED;
      charge.waivedReason = dto.waivedReason;
      // A manual waive is an exemption («Isenta»); LEGACY is only set from «Inscritos».
      charge.waiverReason = ChargeWaiverReason.OTHER;
      const saved = await chargeRepo.save(charge);
      await this.audit.record(
        {
          actorUserId: actor.id ?? null,
          actorRole: actor.role ?? null,
          action: "CHARGE_WAIVED",
          entityType: "Charge",
          entityId: id,
          metadata: { waivedReason: dto.waivedReason, waiverReason: ChargeWaiverReason.OTHER },
        },
        manager,
      );
      return saved;
    });
  }

  // ── one-off / edit / delete ──────────────────────────────────────────────

  /**
   * Ad-hoc PENDING charge (equipment, event fee, …).
   *
   * Schema constraints (see Charge entity): `planId` and `kind` are NOT NULL, `period` is
   * varchar(10) and part of UNIQUE (memberId, planId, period), and there is no description
   * column. So: the plan is the given one or the member's current plan; `period` is a
   * synthetic `OO<8 hex>` value (never collides with YYYY-MM / YYYY); `description` is
   * stored in the CHARGE_CREATED audit metadata only.
   */
  async createOneOff(dto: CreateOneOffChargeDto, actor: Actor = {}) {
    if (!isValidIsoDate(dto.dueDate)) {
      throw new BadRequestException("Data de vencimento inválida (use AAAA-MM-DD).");
    }
    const memberId = dto.memberId.trim();

    // Row + audit commit together; nothing is queued here.
    return this.dataSource.transaction(async (manager) => {
      const member = await manager.getRepository(Member).findOneBy({ id: memberId });
      if (!member) throw new NotFoundException("Sócio não encontrado");

      // Athletes have no plan (deprecated training plan): their one-off is a plan-less
      // MONTHLY charge. Sócios fall back to their membership plan.
      let planId = dto.planId?.trim() || null;
      const athleteOneOff =
        !planId &&
        (dto.kind === PlanKind.TRAINING || (!dto.kind && member.isAthlete));
      if (!planId && !athleteOneOff) planId = member.membershipPlanId;
      let plan: Plan | null = null;
      if (planId) {
        plan = await manager.getRepository(Plan).findOneBy({ id: planId });
        if (!plan) throw new NotFoundException("Plano não encontrado");
        if (dto.kind && plan.kind !== dto.kind) {
          throw new BadRequestException("O plano não corresponde ao tipo indicado.");
        }
        await assertKindModule(this.modules, plan.kind);
      } else if (athleteOneOff) {
        if (!member.isAthlete) {
          throw new BadRequestException("Este registo não é atleta: indica um plano de quota.");
        }
        await assertKindModule(this.modules, ChargeKind.MONTHLY);
      } else {
        throw new BadRequestException(
          "Indica um plano: o sócio não tem plano atribuído para esta cobrança.",
        );
      }

      const chargeRepo = manager.getRepository(Charge);
      const chargeKind = plan ? chargeKindFromPlan(plan.kind) : ChargeKind.MONTHLY;
      const saved = await chargeRepo.save(
        chargeRepo.create({
          memberId: member.id,
          planId: plan?.id ?? null,
          kind: chargeKind,
          period: newOneOffPeriod(),
          suggestedAmountCents: dto.amountCents,
          amountCents: dto.amountCents,
          amountOverridden: false,
          overrideReason: null,
          overriddenByUserId: null,
          dueDate: dto.dueDate,
          status: ChargeStatus.PENDING,
          waivedReason: null,
        }),
      );
      await this.audit.record(
        {
          actorUserId: actor.id ?? null,
          actorRole: actor.role ?? null,
          action: "CHARGE_CREATED",
          entityType: "Charge",
          entityId: saved.id,
          metadata: {
            oneOff: true,
            memberId: saved.memberId,
            planId: saved.planId,
            kind: saved.kind,
            period: saved.period,
            amountCents: saved.amountCents,
            dueDate: saved.dueDate,
            description: dto.description ?? null,
          },
        },
        manager,
      );
      return saved;
    });
  }

  /**
   * Edit the due date (and an audit-only description). Amount changes go through
   * overrideAmount, which requires a reason. `period` is never touched.
   */
  async update(id: string, dto: UpdateChargeDto, actor: Actor = {}) {
    if ("amountCents" in dto && (dto as { amountCents?: number }).amountCents !== undefined) {
      throw new BadRequestException(
        "O valor não se altera neste pedido. Usa a alteração de valor, com motivo.",
      );
    }
    if (dto.dueDate === undefined && dto.description === undefined) {
      throw new BadRequestException("Indica o que alterar (vencimento).");
    }
    if (dto.dueDate !== undefined && !isValidIsoDate(dto.dueDate)) {
      throw new BadRequestException("Data de vencimento inválida (use AAAA-MM-DD).");
    }

    return this.dataSource.transaction(async (manager) => {
      const chargeRepo = manager.getRepository(Charge);
      const charge = await chargeRepo
        .createQueryBuilder("c")
        .setLock("pessimistic_write")
        .where("c.id = :id", { id })
        .getOne();
      if (!charge) throw new NotFoundException("Cobrança não encontrada");
      await assertKindModule(this.modules, charge.kind);

      const before = { dueDate: charge.dueDate, amountCents: charge.amountCents };
      if (dto.dueDate !== undefined) charge.dueDate = dto.dueDate;

      const saved = await chargeRepo.save(charge);
      await this.audit.record(
        {
          actorUserId: actor.id ?? null,
          actorRole: actor.role ?? null,
          action: "CHARGE_UPDATED",
          entityType: "Charge",
          entityId: id,
          metadata: {
            memberId: saved.memberId,
            before,
            after: { dueDate: saved.dueDate, amountCents: saved.amountCents },
            description: dto.description ?? null,
          },
        },
        manager,
      );
      return saved;
    });
  }

  /**
   * Hard delete, only for a charge with ZERO Payment rows that is not PAID.
   * Payment.chargeId is ON DELETE CASCADE, so the database would happily wipe payments:
   * the guard therefore lives here (counted under the charge lock, before the delete) and
   * must never be dropped. Otherwise 409 → use «Dispensar» (waive).
   */
  async remove(id: string, actor: Actor = {}) {
    return this.dataSource.transaction(async (manager) => {
      const chargeRepo = manager.getRepository(Charge);
      const charge = await chargeRepo
        .createQueryBuilder("c")
        .setLock("pessimistic_write")
        .where("c.id = :id", { id })
        .getOne();
      if (!charge) throw new NotFoundException("Cobrança não encontrada");
      await assertKindModule(this.modules, charge.kind);

      const paymentCount = await manager.getRepository(Payment).count({ where: { chargeId: id } });
      if (charge.status === ChargeStatus.PAID || paymentCount > 0) {
        throw new ConflictException(DELETE_CHARGE_CONFLICT);
      }

      await chargeRepo.delete({ id: charge.id });
      await this.audit.record(
        {
          actorUserId: actor.id ?? null,
          actorRole: actor.role ?? null,
          action: "CHARGE_DELETED",
          entityType: "Charge",
          entityId: id,
          metadata: {
            memberId: charge.memberId,
            planId: charge.planId,
            kind: charge.kind,
            period: charge.period,
            amountCents: charge.amountCents,
            dueDate: charge.dueDate,
            status: charge.status,
          },
        },
        manager,
      );
      return { ok: true };
    });
  }

  // ── export ───────────────────────────────────────────────────────────────

  async exportCharges(filters: ChargeFilters & { format?: string }, actor: Actor = {}) {
    const format = (filters.format ?? "csv").toLowerCase();
    if (format !== "csv" && format !== "pdf") {
      throw new BadRequestException("Formato inválido (csv ou pdf).");
    }
    const kinds = await this.accessibleKinds(filters.kind);
    const today = todayLisbonDateString();
    const graceDays = (await this.automation.getSettings())?.graceDaysBeforeOverdue ?? 0;

    // Default export (no status and no overdue flag): unpaid charges only.
    // `status=all` keeps every status so the file matches an unfiltered list.
    const requestedAll = filters.status === "all";
    const effective: ChargeFilters = {
      ...filters,
      status: requestedAll ? undefined : filters.status,
    };
    if (!effective.status && parseBool(effective.overdueOnly) === undefined && !requestedAll) {
      effective.status = UNPAID.join(",");
    }
    const qb = this.buildQuery(effective, kinds, today, graceDays);
    // Fetch one extra row to know whether the cap cut the export short.
    qb.orderBy("c.dueDate", "ASC").addOrderBy("m.fullName", "ASC").take(EXPORT_MAX_ROWS + 1);
    const fetched = await qb.getMany();
    const truncated = fetched.length > EXPORT_MAX_ROWS;
    const charges = truncated ? fetched.slice(0, EXPORT_MAX_ROWS) : fetched;
    const rows = await this.toRows(charges, today, graceDays);

    let buffer: Buffer;
    let contentType: string;
    if (format === "csv") {
      buffer = Buffer.from(buildChargesCsv(rows), "utf8");
      contentType = "text/csv; charset=utf-8";
    } else {
      const subtitleParts = [
        filters.period ? `Período ${filters.period}` : null,
        filters.kind &&
          (filters.kind === PlanKind.TRAINING ||
            filters.kind === ChargeKind.MONTHLY ||
            filters.kind === ChargeKind.REGISTRATION)
          ? "Mensalidades"
          : filters.kind
            ? "Quotas de sócio"
            : null,
        effective.status ? `Estado: ${effective.status}` : null,
        parseBool(effective.overdueOnly) ? "Apenas em atraso" : null,
      ].filter(Boolean);
      const brand = (await this.pdfBrand?.loadClubBrand()) ?? { name: getBrandConfig().clubName };
      buffer = await renderChargesPdf(rows, {
        title: "Cobranças",
        subtitle: subtitleParts.join(" | ") || undefined,
        brand,
      });
      contentType = "application/pdf";
    }

    await this.audit.record({
      actorUserId: actor.id ?? null,
      actorRole: actor.role ?? null,
      action: "CHARGES_EXPORTED",
      entityType: "Charge",
      metadata: {
        format,
        count: rows.length,
        period: filters.period ?? null,
        kind: filters.kind ?? null,
        status: effective.status ?? null,
        overdueOnly: parseBool(effective.overdueOnly) ?? false,
        totalDue: formatEurosCsv(rows.reduce((s, r) => s + r.remainingCents, 0)),
        truncated,
      },
    });
    return {
      buffer,
      contentType,
      filename: chargesExportFilename({
        format,
        period: filters.period,
        // No status filter in effect (status=all, or overdueOnly=false with no status):
        // the file holds every status, so it is named «todas».
        status: requestedAll || !effective.status ? "all" : effective.status,
        overdueOnly: parseBool(effective.overdueOnly) === true,
        today,
      }),
      truncated,
    };
  }

  // ── payments ─────────────────────────────────────────────────────────────

  async recordPayment(id: string, dto: RecordPaymentDto, actor: Actor = {}) {
    const paidAt = dto.paidAt ? parsePaidAt(dto.paidAt) : new Date();

    const { payment, charge, paidCents } = await this.dataSource.transaction(async (manager) => {
      const chargeRepo = manager.getRepository(Charge);
      const paymentRepo = manager.getRepository(Payment);

      const locked = await chargeRepo
        .createQueryBuilder("c")
        .setLock("pessimistic_write")
        .where("c.id = :id", { id })
        .getOne();
      if (!locked) throw new NotFoundException("Cobrança não encontrada");
      await assertKindModule(this.modules, locked.kind);

      if (locked.status === ChargeStatus.PAID) {
        throw new ConflictException("Esta cobrança já está paga.");
      }
      if (locked.status === ChargeStatus.WAIVED) {
        throw new ConflictException("Esta cobrança foi dispensada.");
      }

      const alreadyPaid = await this.paidFor(paymentRepo, id);
      const remaining = remainingCents(locked.amountCents, alreadyPaid);
      const amount = dto.amountCents ?? remaining;
      if (amount <= 0) {
        throw new BadRequestException("Não há valor em dívida para registar.");
      }
      if (amount > remaining) {
        throw new BadRequestException(
          `O valor é superior ao total em dívida (${formatEurosPlain(remaining)} €).`,
        );
      }

      // Always derive memberId from the locked charge. A client-supplied value is only
      // accepted when it matches; never persist a divergent memberId (P2 integrity).
      const memberId = locked.memberId;
      const clientMemberId = dto.memberId?.trim();
      if (clientMemberId && clientMemberId !== memberId) {
        throw new BadRequestException(
          `memberId do pagamento (${clientMemberId}) não corresponde ao da cobrança (${memberId}).`,
        );
      }

      const saved = await paymentRepo.save(
        paymentRepo.create({
          chargeId: locked.id,
          memberId,
          amountCents: amount,
          method: dto.method,
          paidAt,
          reference: dto.reference ?? null,
          notes: dto.notes ?? null,
          recordedByUserId: actor.id ?? null,
        }),
      );
      const totalPaid = alreadyPaid + amount;
      locked.status = chargeStatusFromPaid(locked.amountCents, totalPaid);
      await chargeRepo.save(locked);
      // Same transaction: a failed audit write rolls the payment back, so the admin's
      // retry after an error can never record the payment twice.
      await this.audit.record(
        {
          actorUserId: actor.id ?? null,
          actorRole: actor.role ?? null,
          action: "PAYMENT_RECORDED",
          entityType: "Payment",
          entityId: saved.id,
          metadata: {
            chargeId: locked.id,
            memberId: locked.memberId,
            amountCents: saved.amountCents,
            method: saved.method,
            chargeStatus: locked.status,
          },
        },
        manager,
      );
      return { payment: saved, charge: locked, paidCents: totalPaid };
    });

    await this.enqueueReceipt(charge.id, payment.id);

    return {
      payment,
      charge: {
        id: charge.id,
        status: charge.status,
        amountCents: charge.amountCents,
        paidCents,
        remainingCents: remainingCents(charge.amountCents, paidCents),
      },
    };
  }

  async overrideAmount(
    id: string,
    input: { amountCents: number; reason: string },
    actor: Actor = {},
  ) {
    const reason = input.reason.trim();
    if (!reason) {
      throw new BadRequestException("Indique o motivo da alteração de valor.");
    }
    if (input.amountCents > OVERRIDE_AMOUNT_MAX_CENTS) {
      throw new BadRequestException(
        `O valor não pode exceder ${formatEurosPlain(OVERRIDE_AMOUNT_MAX_CENTS)} €.`,
      );
    }
    if (input.amountCents < 0) {
      throw new BadRequestException("O valor não pode ser negativo.");
    }
    return this.dataSource.transaction(async (manager) => {
      const chargeRepo = manager.getRepository(Charge);
      const paymentRepo = manager.getRepository(Payment);
      const charge = await chargeRepo
        .createQueryBuilder("c")
        .setLock("pessimistic_write")
        .where("c.id = :id", { id })
        .getOne();
      if (!charge) throw new NotFoundException("Cobrança não encontrada");
      await assertKindModule(this.modules, charge.kind);
      if (charge.status !== ChargeStatus.PENDING && charge.status !== ChargeStatus.PARTIAL) {
        throw new ConflictException(
          "Só é possível ajustar o valor de cobranças pendentes ou parciais.",
        );
      }
      const paidCents = await this.paidFor(paymentRepo, id);
      if (input.amountCents < paidCents) {
        throw new BadRequestException(
          `O valor não pode ser inferior ao já pago (${formatEurosPlain(paidCents)} €).`,
        );
      }
      const before = {
        amountCents: charge.amountCents,
        status: charge.status,
        amountOverridden: charge.amountOverridden,
      };
      const nextStatus = chargeStatusFromPaid(input.amountCents, paidCents);
      await chargeRepo.update(
        { id },
        {
          amountCents: input.amountCents,
          amountOverridden: true,
          overrideReason: reason,
          overriddenByUserId: actor.id ?? null,
          status: nextStatus,
        },
      );
      const saved = await chargeRepo.findOneByOrFail({ id });
      await this.audit.record(
        {
          actorUserId: actor.id ?? null,
          actorRole: actor.role ?? null,
          action: "CHARGE_AMOUNT_OVERRIDDEN",
          entityType: "Charge",
          entityId: id,
          metadata: {
            memberId: saved.memberId,
            override: true,
            before,
            after: {
              amountCents: saved.amountCents,
              status: saved.status,
              amountOverridden: saved.amountOverridden,
            },
            reason,
          },
        },
        manager,
      );
      return saved;
    });
  }

  /**
   * Allocate a lump-sum payment across the member's open charges (oldest due date first;
   * registration before monthly when due dates tie).
   */
  async recordMemberPayment(
    input: {
      memberId: string;
      amountCents: number;
      method: RecordPaymentDto["method"];
      paidAt?: string;
      reference?: string | null;
      notes?: string | null;
    },
    actor: Actor = {},
  ) {
    const memberId = input.memberId.trim();
    if (input.amountCents <= 0) {
      throw new BadRequestException("O valor do pagamento tem de ser positivo.");
    }
    const paidAt = input.paidAt ? parsePaidAt(input.paidAt) : new Date();
    const flags = await assertBillingEnabled(this.modules);
    const kinds = enabledChargeKinds(flags);

    const { payments, allocations } = await this.dataSource.transaction(async (manager) => {
      const member = await manager.getRepository(Member).findOneBy({ id: memberId });
      if (!member) throw new NotFoundException("Membro não encontrado");

      const chargeRepo = manager.getRepository(Charge);
      const paymentRepo = manager.getRepository(Payment);
      const open = await chargeRepo
        .createQueryBuilder("c")
        .setLock("pessimistic_write")
        .where("c.memberId = :memberId", { memberId })
        .andWhere("c.kind IN (:...kinds)", { kinds })
        .andWhere("c.status IN (:...statuses)", {
          statuses: UNPAID,
        })
        .orderBy("c.dueDate", "ASC")
        .addOrderBy(
          `CASE c.kind WHEN '${ChargeKind.REGISTRATION}' THEN 0 WHEN '${ChargeKind.MONTHLY}' THEN 1 ELSE 2 END`,
          "ASC",
        )
        .addOrderBy("c.id", "ASC")
        .getMany();

      let totalOwed = 0;
      const owedByCharge: Array<{ charge: Charge; alreadyPaid: number; owed: number }> = [];
      for (const charge of open) {
        await assertKindModule(this.modules, charge.kind);
        const alreadyPaid = await this.paidFor(paymentRepo, charge.id);
        const owed = remainingCents(charge.amountCents, alreadyPaid);
        if (owed <= 0) continue;
        totalOwed += owed;
        owedByCharge.push({ charge, alreadyPaid, owed });
      }

      if (owedByCharge.length === 0) {
        throw new BadRequestException("Não há cobranças em aberto para este membro.");
      }
      if (input.amountCents > totalOwed) {
        throw new BadRequestException(
          `O valor é superior ao total em dívida (${formatEurosPlain(totalOwed)} €).`,
        );
      }

      let remainingPay = input.amountCents;
      const created: Payment[] = [];
      const allocations: Array<{
        chargeId: string;
        paymentId: string;
        amountCents: number;
        chargeStatus: ChargeStatus;
      }> = [];

      for (const { charge, alreadyPaid, owed } of owedByCharge) {
        if (remainingPay <= 0) break;
        const slice = Math.min(remainingPay, owed);
        const saved = await paymentRepo.save(
          paymentRepo.create({
            chargeId: charge.id,
            memberId,
            amountCents: slice,
            method: input.method,
            paidAt,
            reference: input.reference ?? null,
            notes: input.notes ?? null,
            recordedByUserId: actor.id ?? null,
          }),
        );
        const totalPaid = alreadyPaid + slice;
        charge.status = chargeStatusFromPaid(charge.amountCents, totalPaid);
        await chargeRepo.save(charge);
        await this.audit.record(
          {
            actorUserId: actor.id ?? null,
            actorRole: actor.role ?? null,
            action: "PAYMENT_RECORDED",
            entityType: "Payment",
            entityId: saved.id,
            metadata: {
              chargeId: charge.id,
              memberId,
              amountCents: slice,
              method: input.method,
              chargeStatus: charge.status,
              bulk: true,
            },
          },
          manager,
        );
        created.push(saved);
        allocations.push({
          chargeId: charge.id,
          paymentId: saved.id,
          amountCents: slice,
          chargeStatus: charge.status,
        });
        remainingPay -= slice;
      }

      return { payments: created, allocations };
    });

    // One grouped receipt for the whole lump-sum allocation (not one email per slice).
    await enqueueGroupedReceiptJob(
      { queue: this.queue, modules: this.modules, logger: this.logger },
      allocations.map((a) => ({ chargeId: a.chargeId, paymentId: a.paymentId })),
    );

    return {
      payments,
      allocations,
    };
  }

  // ── helpers ──────────────────────────────────────────────────────────────

  private enqueueReceipt(chargeId: string, paymentId: string) {
    return enqueueReceiptJob(
      { queue: this.queue, modules: this.modules, logger: this.logger },
      chargeId,
      paymentId,
    );
  }

  private async paidFor(repo: Repository<Payment>, chargeId: string): Promise<number> {
    const raw = await repo
      .createQueryBuilder("p")
      .select("COALESCE(SUM(p.amountCents), 0)", "sum")
      .where("p.chargeId = :chargeId", { chargeId })
      .getRawOne<{ sum: string }>();
    return sumCents(raw);
  }

  /** Kinds visible to the admin given module flags (and an optional kind filter). */
  private async accessibleKinds(kind?: string): Promise<ChargeKind[]> {
    const flags = await assertBillingEnabled(this.modules);
    const enabled = enabledChargeKinds(flags);
    if (kind) {
      let parsed: ChargeKind;
      try {
        parsed = parseChargeKindFilter(kind);
      } catch {
        throw new BadRequestException(
          "Filtro «kind» inválido (REGISTRATION, MONTHLY, MEMBERSHIP ou TRAINING).",
        );
      }
      await assertKindModule(this.modules, parsed);
      return [parsed];
    }
    return enabled;
  }

  private buildQuery(
    filters: ChargeFilters,
    kinds: ChargeKind[],
    today: string,
    graceDays = 0,
  ): SelectQueryBuilder<Charge> {
    const qb = this.charges
      .createQueryBuilder("c")
      .leftJoinAndSelect("c.member", "m")
      .leftJoinAndSelect("c.plan", "p")
      .where("c.kind IN (:...kinds)", { kinds });

    if (filters.period) applyChargePeriodFilter(qb, filters.period);
    if (filters.memberId) qb.andWhere("c.memberId = :memberId", { memberId: filters.memberId });
    if (filters.status) {
      const statuses = filters.status
        .split(",")
        .map((s) => s.trim().toUpperCase())
        .filter(Boolean);
      const valid = Object.values(ChargeStatus) as string[];
      if (statuses.length === 0 || statuses.some((s) => !valid.includes(s))) {
        throw new BadRequestException("Filtro «status» inválido.");
      }
      qb.andWhere("c.status IN (:...statuses)", { statuses });
    }
    if (parseBool(filters.overdueOnly)) {
      qb.andWhere("c.status IN (:...overdueStatuses)", { overdueStatuses: UNPAID });
      qb.andWhere("c.dueDate < :overdueBefore", {
        overdueBefore: overdueBeforeDate(today, graceDays),
      });
    }
    const search = filters.search?.trim();
    if (search) {
      qb.andWhere(
        `(m.fullName ILIKE :q ESCAPE '\\' OR m.email ILIKE :q ESCAPE '\\' OR m.memberNumber ILIKE :q ESCAPE '\\')`,
        { q: `%${escapeLike(search)}%` },
      );
    }
    return qb;
  }

  private async toRows(charges: Charge[], today: string, graceDays = 0): Promise<ChargeRow[]> {
    const paidMap = new Map<string, number>();
    const pendingConfirm = new Set<string>();
    const modalityNames = new Map<string, string[]>();
    const lastNotified = new Map<string, string>();
    if (charges.length > 0) {
      const raw = await this.payments
        .createQueryBuilder("p")
        .select("p.chargeId", "chargeId")
        .addSelect("COALESCE(SUM(p.amountCents), 0)", "sum")
        .where("p.chargeId IN (:...ids)", { ids: charges.map((c) => c.id) })
        .groupBy("p.chargeId")
        .getRawMany<{ chargeId: string; sum: string }>();
      for (const r of raw) paidMap.set(r.chargeId, Number(r.sum));

      const memberIds = [...new Set(charges.map((c) => c.memberId))];
      const confirmRows: Array<{ memberId: string }> = await this.dataSource.query(
        `
        SELECT DISTINCT mm."memberId" AS "memberId"
        FROM "MemberModality" mm
        INNER JOIN "Modality" mod ON mod.id = mm."modalityId"
        INNER JOIN "PriceGroup" pg ON pg.id = mod."priceGroupId"
        WHERE mm."memberId" = ANY($1)
          AND mm."endedAt" IS NULL
          AND pg."amountPendingConfirmation" = true
          AND pg.active = true
        `,
        [memberIds],
      );
      for (const r of confirmRows) pendingConfirm.add(r.memberId);

      // Shown under the name instead of the old «Plano» column (and in the exports).
      const modalityRows: Array<{ memberId: string; name: string }> = await this.dataSource.query(
        `
        SELECT mm."memberId" AS "memberId", mod.name AS name
        FROM "MemberModality" mm
        INNER JOIN "Modality" mod ON mod.id = mm."modalityId"
        WHERE mm."memberId" = ANY($1)
          AND mm."endedAt" IS NULL
        ORDER BY mod."order" ASC, mod.name ASC
        `,
        [memberIds],
      );
      for (const r of modalityRows ?? []) {
        const list = modalityNames.get(r.memberId) ?? [];
        list.push(r.name);
        modalityNames.set(r.memberId, list);
      }

      // Last «Enviar notificação» that went out (or is going out) to each athlete.
      const notifiedRows: Array<{ memberId: string; lastAt: Date | string | null }> =
        await this.dataSource.query(
          `
          SELECT r."memberId" AS "memberId", MAX(r."createdAt") AS "lastAt"
          FROM "NotificationRecipient" r
          WHERE r."memberId" = ANY($1)
            AND r.status NOT IN ('SKIPPED', 'FAILED')
          GROUP BY r."memberId"
          `,
          [memberIds],
        );
      for (const r of notifiedRows ?? []) {
        if (r?.lastAt) lastNotified.set(r.memberId, new Date(r.lastAt).toISOString());
      }
    }

    const unpaidMemberIds = [
      ...new Set(charges.filter((c) => UNPAID.includes(c.status)).map((c) => c.memberId)),
    ];
    const settings = charges.length > 0 ? await this.automation.getSettings() : null;
    const openByMember = new Map<string, Charge[]>();
    if (unpaidMemberIds.length > 0) {
      const open = await this.charges.find({
        where: { memberId: In(unpaidMemberIds), status: In(UNPAID) },
        relations: { plan: true },
        order: { dueDate: "ASC" },
      });
      for (const c of open) {
        const list = openByMember.get(c.memberId) ?? [];
        list.push(c);
        openByMember.set(c.memberId, list);
      }
    }

    return charges.map((c) =>
      this.toRow(
        c,
        paidMap.get(c.id) ?? 0,
        today,
        graceDays,
        pendingConfirm.has(c.memberId),
        modalityNames.get(c.memberId) ?? [],
        lastNotified.get(c.memberId) ?? null,
        openByMember.get(c.memberId) ?? [],
        paidMap,
        settings?.paymentInstructions ?? null,
      ),
    );
  }

  private toRow(
    charge: Charge,
    paidCents: number,
    today: string,
    graceDays = 0,
    amountPendingConfirmation = false,
    modalities: string[] = [],
    lastNotifiedAt: string | null = null,
    openCharges: Charge[] = [],
    paidMap: Map<string, number> = new Map(),
    paymentInstructions: string | null = null,
  ): ChargeRow {
    const remaining = remainingCents(charge.amountCents, paidCents);
    const overdue = isChargeOverdue(charge.status, charge.dueDate, today, graceDays);
    const member = charge.member ?? null;
    const plan = charge.plan ?? null;
    const unpaid = UNPAID.includes(charge.status);

    let whatsappUrl: string | null = null;
    if (unpaid && member) {
      const lines = (openCharges.length > 0 ? openCharges : [charge]).map((c) => ({
        kind: c.kind,
        planName: c.plan?.name ?? plan?.name ?? "",
        period: c.period,
        amountCents: remainingCents(c.amountCents, paidMap.get(c.id) ?? (c.id === charge.id ? paidCents : 0)),
        dueDate: c.dueDate,
        overdue: isChargeOverdue(c.status, c.dueDate, today, graceDays),
      }));
      const message = buildCombinedPaymentReminderMessage({
        memberName: member.fullName,
        lines,
        paymentInstructions,
      });
      whatsappUrl = buildWhatsAppReminderUrl(member.phone ?? member.guardianPhone, message);
    }

    return {
      id: charge.id,
      memberId: charge.memberId,
      planId: charge.planId,
      kind: charge.kind,
      period: charge.period,
      suggestedAmountCents: charge.suggestedAmountCents,
      amountCents: charge.amountCents,
      amountOverridden: charge.amountOverridden,
      overrideReason: charge.overrideReason,
      dueDate: charge.dueDate,
      status: charge.status,
      waivedReason: charge.waivedReason,
      paidCents,
      remainingCents: remaining,
      isOverdue: overdue,
      amountPendingConfirmation:
        charge.kind === ChargeKind.MONTHLY ? amountPendingConfirmation : false,
      member: member
        ? {
            id: member.id,
            fullName: member.fullName,
            email: member.email,
            phone: member.phone,
            memberNumber: member.memberNumber,
            photoKey: member.photoKey ?? null,
            modalities,
            ...contactFlags(member),
          }
        : null,
      plan: plan ? { id: plan.id, name: plan.name, kind: plan.kind } : null,
      whatsappUrl,
      lastNotifiedAt,
    };
  }
}
