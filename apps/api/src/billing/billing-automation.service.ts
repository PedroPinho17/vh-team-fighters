import { randomBytes } from "node:crypto";
import { Inject, Injectable, Logger } from "@nestjs/common";
import { InjectDataSource, InjectRepository } from "@nestjs/typeorm";
import * as Sentry from "@sentry/nestjs";

function newChargeId(): string {
  return `chg_${randomBytes(12).toString("hex")}`;
}
import {
  BillingSettings,
  Charge,
  ChargeKind,
  ChargeStatus,
  ChargeWaiverReason,
  Member,
  MemberModality,
  MemberStatus,
  Modality,
  Payment,
  Plan,
  PlanKind,
  BillingCycle,
  REGISTRATION_PERIOD,
} from "@vh/database";
import {
  calculateMonthlyFeeCents,
  type MonthlyFeeResult,
  type PriceGroupInput,
} from "@vh/shared";
import { DataSource, EntityManager, In, Repository } from "typeorm";
import { AuditService } from "./audit.service";
import type { Actor } from "../charges/charges.service";
import { ModulesService } from "../modules/modules.service";
import {
  applyProrationRatio,
  chargeStatusFromPaid,
  lisbonDate,
  prorationRatioFor,
  todayLisbonDateString,
} from "./billing.utils";

export const DEFAULT_MONTHLY_DUE_DAY = 8;

/**
 * How the one-off registration (inscrição) of a new athlete is handled:
 * - CHARGE: PENDING with the settings fee, or the amount the admin typed;
 * - LEGACY: athlete from before the app, WAIVED + LEGACY, nothing owed;
 * - EXEMPT: WAIVED + OTHER, with a short reason.
 */
export type RegistrationOption =
  | { mode: "CHARGE"; amountCents?: number | null }
  | { mode: "LEGACY" }
  | { mode: "EXEMPT"; reason: string };

export type RegistrationInsertResult = "created" | "waived" | "skipped";

/** Effective monthly fee of an athlete and where it came from. */
export type EffectiveMonthlyFee = {
  amountCents: number;
  source: "override" | "plan" | "modalities";
  /** Some active modality has no price group (only meaningful for source "modalities"). */
  missingPriceGroup: boolean;
};

/**
 * The one price-precedence rule (billing, «Primeiro pagamento» and the pricing endpoint):
 * a fee typed by hand > the athlete's training plan (only passed while the «plans» module
 * is on and the plan is usable) > the price groups of the active modalities.
 */
export function resolveMonthlyFee(input: {
  manualCents?: number | null;
  planCents?: number | null;
  modalities: MonthlyFeeResult;
}): EffectiveMonthlyFee {
  if (input.manualCents != null) {
    return { amountCents: input.manualCents, source: "override", missingPriceGroup: false };
  }
  if (input.planCents != null) {
    return { amountCents: input.planCents, source: "plan", missingPriceGroup: false };
  }
  return {
    amountCents: input.modalities.suggestedAmountCents,
    source: "modalities",
    missingPriceGroup: input.modalities.missingPriceGroup,
  };
}

/** A plan an athlete can be billed by: active, TRAINING, monthly. */
export function isUsableTrainingPlan(
  plan: Pick<Plan, "active" | "kind" | "billingCycle"> | null | undefined,
): boolean {
  return Boolean(plan && plan.active && plan.kind === PlanKind.TRAINING && plan.billingCycle === BillingCycle.MONTHLY);
}

type ModalityPriceRow = { priceGroup?: PriceGroupInput | null } | null | undefined;

/** Price-group inputs (and how many modalities lack one) from modality rows. */
function priceGroupInputs(modalities: ModalityPriceRow[]): {
  groups: PriceGroupInput[];
  modalitiesWithoutGroup: number;
} {
  let modalitiesWithoutGroup = 0;
  const groups: PriceGroupInput[] = [];
  for (const mod of modalities) {
    const pg = mod?.priceGroup;
    if (!pg) {
      modalitiesWithoutGroup += 1;
      continue;
    }
    groups.push({
      id: pg.id,
      monthlyPriceCents: pg.monthlyPriceCents,
      addOnPriceCents: pg.addOnPriceCents,
      active: pg.active,
    });
  }
  return { groups, modalitiesWithoutGroup };
}

@Injectable()
export class BillingAutomationService {
  private readonly logger = new Logger(BillingAutomationService.name);

  constructor(
    @InjectDataSource() private readonly dataSource: DataSource,
    @InjectRepository(BillingSettings)
    private readonly billingSettings: Repository<BillingSettings>,
    @InjectRepository(Member) private readonly members: Repository<Member>,
    @Inject(AuditService) private readonly audit: AuditService,
    @Inject(ModulesService) private readonly modules: ModulesService,
  ) {}

  async getSettings(manager?: EntityManager): Promise<BillingSettings> {
    const repo = manager ? manager.getRepository(BillingSettings) : this.billingSettings;
    let row = await repo.findOne({ where: { id: "default" } });
    if (!row) {
      row = await repo.save(
        repo.create({
          id: "default",
          registrationFeeCents: 2500,
          chargeRegistrationOnReactivate: false,
          prorateFirstMonth: false,
        }),
      );
    }
    return row;
  }

  /** Monthly price for a set of modalities (the «Novo atleta» live summary). */
  async suggestedMonthlyForModalities(
    modalityIds: string[],
    manager?: EntityManager,
  ): Promise<MonthlyFeeResult> {
    const ids = [...new Set(modalityIds.map((id) => id.trim()).filter(Boolean))];
    if (!ids.length) return calculateMonthlyFeeCents([]);
    const repo = manager
      ? manager.getRepository(Modality)
      : this.dataSource.getRepository(Modality);
    const rows = await repo.find({ where: { id: In(ids) }, relations: { priceGroup: true } });
    const { groups, modalitiesWithoutGroup } = priceGroupInputs(rows as ModalityPriceRow[]);
    return calculateMonthlyFeeCents(groups, { modalitiesWithoutGroup });
  }

  /**
   * The monthly fee billing uses (see resolveMonthlyFee): `Member.monthlyFeeCents` when set,
   * else the training plan while the «plans» module is on, else the active modalities.
   */
  async effectiveMonthlyFee(
    member: Pick<Member, "id"> & { monthlyFeeCents?: number | null; trainingPlanId?: string | null },
    manager?: EntityManager,
  ): Promise<EffectiveMonthlyFee> {
    if (member.monthlyFeeCents != null) {
      return resolveMonthlyFee({ manualCents: member.monthlyFeeCents, modalities: calculateMonthlyFeeCents([]) });
    }
    const planCents = await this.trainingPlanCents(member.trainingPlanId, manager);
    if (planCents != null) {
      return resolveMonthlyFee({ planCents, modalities: calculateMonthlyFeeCents([]) });
    }
    return resolveMonthlyFee({ modalities: await this.suggestedMonthlyForMember(member.id, manager) });
  }

  /** Monthly price of a training plan, or null when the module is off or the plan is not usable. */
  async trainingPlanCents(planId: string | null | undefined, manager?: EntityManager): Promise<number | null> {
    if (!planId) return null;
    const [payments, plans] = await Promise.all([
      this.modules.isEnabled("payments"),
      this.modules.isEnabled("plans"),
    ]);
    if (!payments || !plans) return null;
    const repo = manager ? manager.getRepository(Plan) : this.dataSource.getRepository(Plan);
    const plan = await repo.findOneBy({ id: planId });
    return isUsableTrainingPlan(plan) ? plan!.amountCents : null;
  }

  async suggestedMonthlyForMember(
    memberId: string,
    manager?: EntityManager,
  ): Promise<MonthlyFeeResult> {
    const repo = manager
      ? manager.getRepository(MemberModality)
      : this.dataSource.getRepository(MemberModality);
    const rows = await repo
      .createQueryBuilder("mm")
      .innerJoinAndSelect("mm.modality", "mod")
      .leftJoinAndSelect("mod.priceGroup", "pg")
      .where("mm.memberId = :memberId", { memberId })
      .andWhere("mm.endedAt IS NULL")
      .getMany();

    const { groups, modalitiesWithoutGroup } = priceGroupInputs(
      rows.map((mm) => mm.modality as ModalityPriceRow),
    );
    return calculateMonthlyFeeCents(groups, { modalitiesWithoutGroup });
  }

  /**
   * Monthly due date in Lisbon: max(8th of the period month, today).
   */
  dueDateForMonthlyPeriod(
    period: string,
    dueDay = DEFAULT_MONTHLY_DUE_DAY,
    now = new Date(),
  ): string {
    const m = /^(\d{4})-(\d{2})$/.exec(period);
    if (!m) throw new Error(`Invalid monthly period: ${period}`);
    const day = String(Math.min(Math.max(dueDay, 1), 28)).padStart(2, "0");
    const eighth = `${m[1]}-${m[2]}-${day}`;
    const today = todayLisbonDateString(now);
    return eighth >= today ? eighth : today;
  }

  /** PENDING registration with the settings fee, for an ACTIVE athlete without one. */
  async ensureRegistrationCharge(
    memberId: string,
    manager: EntityManager,
    actor: Actor = {},
  ): Promise<"created" | "skipped"> {
    const member = await manager.getRepository(Member).findOneBy({ id: memberId });
    if (!member || member.status !== MemberStatus.ACTIVE || !member.isAthlete) {
      return "skipped";
    }
    const result = await this.insertRegistrationCharge(memberId, { mode: "CHARGE" }, manager, actor);
    return result === "skipped" ? "skipped" : "created";
  }

  /**
   * The member's single registration charge (REGISTRATION / INSCRICAO), insert-or-ignore.
   * LEGACY and EXEMPT are stored WAIVED with nothing owed (`amountCents` 0) and the settings
   * fee kept as the suggestion; they never take a payment or a reminder.
   */
  async insertRegistrationCharge(
    memberId: string,
    option: RegistrationOption,
    manager: EntityManager,
    actor: Actor = {},
    extraAudit: Record<string, unknown> = {},
  ): Promise<RegistrationInsertResult> {
    const existing = await manager.getRepository(Charge).findOne({
      where: { memberId, kind: ChargeKind.REGISTRATION, period: REGISTRATION_PERIOD },
    });
    if (existing) return "skipped";

    const settings = await this.getSettings(manager);
    const fee = settings.registrationFeeCents;
    const waived = option.mode !== "CHARGE";
    const typed = option.mode === "CHARGE" ? option.amountCents : null;
    const amount = waived ? 0 : (typed ?? fee);
    const overridden = !waived && typed != null && typed !== fee;
    const id = newChargeId();
    const insertResult = await manager
      .createQueryBuilder()
      .insert()
      .into(Charge)
      .values({
        id,
        memberId,
        planId: null,
        kind: ChargeKind.REGISTRATION,
        period: REGISTRATION_PERIOD,
        suggestedAmountCents: fee,
        amountCents: amount,
        amountOverridden: overridden,
        overrideReason: overridden ? "Valor definido na criação do atleta." : null,
        overriddenByUserId: overridden ? (actor.id ?? null) : null,
        prorationRatio: null,
        dueDate: todayLisbonDateString(),
        status: waived ? ChargeStatus.WAIVED : ChargeStatus.PENDING,
        waiverReason:
          option.mode === "LEGACY"
            ? ChargeWaiverReason.LEGACY
            : option.mode === "EXEMPT"
              ? ChargeWaiverReason.OTHER
              : null,
        waivedReason: option.mode === "EXEMPT" ? option.reason : null,
      })
      .orIgnore()
      .returning("id")
      .execute();

    const inserted = Array.isArray(insertResult.raw) && insertResult.raw.length > 0;
    if (!inserted) return "skipped";

    await this.audit.record(
      {
        actorUserId: actor.id ?? null,
        actorRole: actor.role ?? null,
        action: waived ? "CHARGE_WAIVED" : "CHARGE_CREATED",
        entityType: "Charge",
        entityId: id,
        metadata: {
          auto: true,
          kind: ChargeKind.REGISTRATION,
          memberId,
          period: REGISTRATION_PERIOD,
          amountCents: amount,
          ...(waived
            ? { waiverReason: option.mode === "LEGACY" ? ChargeWaiverReason.LEGACY : ChargeWaiverReason.OTHER }
            : {}),
          ...extraAudit,
        },
      },
      manager,
    );
    return waived ? "waived" : "created";
  }

  async ensureMonthlyCharge(
    memberId: string,
    period: string,
    manager: EntityManager,
    actor: Actor = {},
  ): Promise<"created" | "skipped"> {
    const memberRepo = manager.getRepository(Member);
    const member = await memberRepo.findOneBy({ id: memberId });
    if (!member || member.status !== MemberStatus.ACTIVE || !member.isAthlete) {
      return "skipped";
    }

    const chargeRepo = manager.getRepository(Charge);
    const existing = await chargeRepo.findOne({
      where: { memberId, kind: ChargeKind.MONTHLY, period },
    });
    if (existing) return "skipped";

    const fee = await this.effectiveMonthlyFee(member, manager);
    let amount = fee.amountCents;
    let prorationRatio: string | null = null;
    const settings = await this.getSettings(manager);
    const today = lisbonDate();
    if (settings.prorateFirstMonth && period === today.yearMonth) {
      const priorMonthly = await chargeRepo.count({
        where: { memberId, kind: ChargeKind.MONTHLY },
      });
      if (priorMonthly === 0) {
        const ratio = prorationRatioFor(today);
        const prorated = applyProrationRatio(amount, ratio);
        if (prorated !== amount) {
          prorationRatio = ratio;
          amount = prorated;
        }
      }
    }

    // A modality without a price group is warned in the UI; do not open a 0 EUR monthly charge.
    if (amount <= 0) return "skipped";

    const id = newChargeId();
    const insertResult = await manager
      .createQueryBuilder()
      .insert()
      .into(Charge)
      .values({
        id,
        memberId,
        planId: null,
        kind: ChargeKind.MONTHLY,
        period,
        suggestedAmountCents: amount,
        amountCents: amount,
        amountOverridden: false,
        overrideReason: null,
        overriddenByUserId: null,
        prorationRatio,
        dueDate: this.dueDateForMonthlyPeriod(period, settings.monthlyDueDay),
        status: ChargeStatus.PENDING,
        waivedReason: null,
      })
      .orIgnore()
      .returning("id")
      .execute();

    const inserted =
      Array.isArray(insertResult.raw) && insertResult.raw.length > 0;
    if (!inserted) return "skipped";

    await this.audit.record(
      {
        actorUserId: actor.id ?? null,
        actorRole: actor.role ?? null,
        action: "CHARGE_CREATED",
        entityType: "Charge",
        entityId: id,
        metadata: {
          auto: true,
          kind: ChargeKind.MONTHLY,
          period,
          memberId,
          suggestedAmountCents: amount,
          feeSource: fee.source,
          prorated: prorationRatio != null,
          prorationRatio,
        },
      },
      manager,
    );
    return "created";
  }

  /**
   * First charges of a new ACTIVE athlete, in the caller's transaction: the registration as
   * chosen (charged, LEGACY or exempt) and the current month's MONTHLY charge. With the
   * payments module off nothing is created.
   */
  async ensureAthleteOnCreate(
    memberId: string,
    manager: EntityManager,
    actor: Actor = {},
    registration: RegistrationOption = { mode: "CHARGE" },
  ): Promise<{ registration: RegistrationInsertResult; monthly: "created" | "skipped" } | null> {
    if (!(await this.modules.isEnabled("payments"))) return null;
    const member = await manager.getRepository(Member).findOneBy({ id: memberId });
    if (!member?.isAthlete || member.status !== MemberStatus.ACTIVE) return null;
    const reg = await this.insertRegistrationCharge(memberId, registration, manager, actor);
    const monthly = await this.ensureMonthlyCharge(memberId, lisbonDate().yearMonth, manager, actor);
    return { registration: reg, monthly };
  }

  /**
   * Daily / manual generation: per ACTIVE athlete, insert-or-ignore. PAUSED and LEFT athletes
   * are never charged. One failure never aborts the rest.
   */
  async ensureAllMonthlyCharges(
    period?: string,
    actor: Actor = {},
  ): Promise<{ period: string; created: number; skipped: number; failed: number }> {
    const target = period?.trim() || lisbonDate().yearMonth;
    const athletes = await this.members.find({
      where: { status: MemberStatus.ACTIVE, isAthlete: true },
      select: ["id"],
    });

    let created = 0;
    let skipped = 0;
    let failed = 0;

    for (const { id } of athletes) {
      try {
        const result = await this.dataSource.transaction(async (manager) =>
          this.ensureMonthlyCharge(id, target, manager, actor),
        );
        if (result === "created") created += 1;
        else skipped += 1;
      } catch (error) {
        failed += 1;
        const message = error instanceof Error ? error.message : String(error);
        this.logger.error(`Monthly charge failed for member ${id}: ${message}`);
        Sentry.captureException(error, {
          tags: { billing: "monthly-ensure", memberId: id, period: target },
        });
      }
    }

    await this.audit.record({
      actorUserId: actor.id ?? null,
      actorRole: actor.role ?? null,
      action: "CHARGES_GENERATED",
      entityType: "Charge",
      metadata: {
        period: target,
        kind: ChargeKind.MONTHLY,
        created,
        skipped,
        failed,
        automated: true,
      },
    });

    this.logger.log(
      `Monthly charges for ${target}: created=${created}, skipped=${skipped}, failed=${failed} (${athletes.length} athletes)`,
    );
    return { period: target, created, skipped, failed };
  }

  /**
   * On a price-group price change: lock PENDING current-month monthly charges with zero
   * payments that are not overridden; update only amount columns; audit before/after.
   * (A change of an athlete's modalities or monthly amount applies from the next month only.)
   */
  async recomputeCurrentMonthly(
    memberId: string,
    manager?: EntityManager,
    actor: Actor = {},
  ): Promise<number> {
    const run = async (em: EntityManager) => {
      const period = lisbonDate().yearMonth;
      const chargeRepo = em.getRepository(Charge);
      const paymentRepo = em.getRepository(Payment);
      const charges = await chargeRepo
        .createQueryBuilder("c")
        .setLock("pessimistic_write")
        .where("c.memberId = :memberId", { memberId })
        .andWhere("c.kind = :kind", { kind: ChargeKind.MONTHLY })
        .andWhere("c.period = :period", { period })
        .andWhere("c.status = :status", { status: ChargeStatus.PENDING })
        .andWhere("c.amountOverridden = false")
        .getMany();
      if (!charges.length) return 0;

      // A per-member amount does not follow price-group prices.
      const member = await em.getRepository(Member).findOneBy({ id: memberId });
      // Neither does a fee typed by hand or a training plan (module «plans»).
      if (member?.monthlyFeeCents != null) return 0;
      const suggested = await this.effectiveMonthlyFee(
        { id: memberId, monthlyFeeCents: null, trainingPlanId: member?.trainingPlanId ?? null },
        em,
      );
      if (suggested.source !== "modalities") return 0;
      let updated = 0;
      for (const charge of charges) {
        const paid = await paymentRepo
          .createQueryBuilder("p")
          .select("COALESCE(SUM(p.amountCents), 0)", "sum")
          .where("p.chargeId = :id", { id: charge.id })
          .getRawOne<{ sum: string }>();
        const paidCents = Number(paid?.sum ?? 0);
        if (paidCents > 0) continue;

        const before = {
          suggestedAmountCents: charge.suggestedAmountCents,
          amountCents: charge.amountCents,
          status: charge.status,
          prorationRatio: charge.prorationRatio,
        };
        const full = suggested.amountCents;
        const nextAmount = applyProrationRatio(full, charge.prorationRatio);
        const nextStatus = chargeStatusFromPaid(nextAmount, paidCents);

        await chargeRepo.update(
          { id: charge.id },
          {
            suggestedAmountCents: nextAmount,
            amountCents: nextAmount,
            status: nextStatus,
          },
        );
        const system = !actor.id;
        await this.audit.record(
          {
            actorUserId: actor.id ?? null,
            actorRole: system ? "system" : (actor.role ?? null),
            action: "CHARGE_RECOMPUTED",
            entityType: "Charge",
            entityId: charge.id,
            metadata: {
              memberId,
              period,
              actor: system ? "system" : (actor.role ?? null),
              before,
              after: {
                suggestedAmountCents: nextAmount,
                amountCents: nextAmount,
                status: nextStatus,
                prorationRatio: charge.prorationRatio,
              },
            },
          },
          em,
        );
        updated += 1;
      }
      return updated;
    };
    if (manager) return run(manager);
    return this.dataSource.transaction(run);
  }

  /**
   * Recompute current-month PENDING non-overridden monthly charges for every athlete
   * linked to the given price group (via active modalities).
   */
  async recomputeAthletesForPriceGroup(
    priceGroupId: string,
    manager: EntityManager,
    actor: Actor = {},
  ): Promise<number> {
    const rows: Array<{ memberId: string }> = await manager.query(
      `
      SELECT DISTINCT mm."memberId" AS "memberId"
      FROM "MemberModality" mm
      INNER JOIN "Modality" mod ON mod.id = mm."modalityId"
      INNER JOIN "Member" m ON m.id = mm."memberId"
      WHERE mod."priceGroupId" = $1
        AND mm."endedAt" IS NULL
        AND m."isAthlete" = true
        AND m.status = 'ACTIVE'
      `,
      [priceGroupId],
    );
    let total = 0;
    for (const row of rows) {
      total += await this.recomputeCurrentMonthly(row.memberId, manager, actor);
    }
    return total;
  }

  /**
   * Billing when an athlete becomes ACTIVE:
   * - returning (PAUSED or LEFT → ACTIVE): only the current month's MONTHLY charge, if it does
   *   not exist yet. Never a registration: they paid it (or were LEGACY / exempt) before;
   * - becoming an athlete for the first time: the registration (settings fee) when there is
   *   none, plus the current month.
   * Pending charges from before a pause stay as they are.
   */
  async ensureBillingForActiveAthlete(
    memberId: string,
    options: { reactivating: boolean },
    manager: EntityManager,
    actor: Actor = {},
  ): Promise<void> {
    if (!(await this.modules.isEnabled("payments"))) return;
    const member = await manager.getRepository(Member).findOneBy({ id: memberId });
    if (!member || member.status !== MemberStatus.ACTIVE || !member.isAthlete) return;

    if (!options.reactivating) {
      await this.ensureRegistrationCharge(memberId, manager, actor);
    }
    await this.ensureMonthlyCharge(memberId, lisbonDate().yearMonth, manager, actor);
  }
}
