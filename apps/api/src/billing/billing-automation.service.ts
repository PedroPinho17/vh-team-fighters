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
  Member,
  MemberModality,
  MemberStatus,
  Payment,
  REGISTRATION_PERIOD,
} from "@vh/database";
import { calculateMonthlyFeeCents, type MonthlyFeeResult } from "@vh/shared";
import { DataSource, EntityManager, Repository } from "typeorm";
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

/** Reactivation registration period: `INSC-YYYY-MM` (Lisbon). */
export function reactivationRegistrationPeriod(now = new Date()): string {
  return `INSC-${lisbonDate(now).yearMonth}`;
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

    let modalitiesWithoutGroup = 0;
    const groups = [];
    for (const mm of rows) {
      const pg = mm.modality?.priceGroup;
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

  async ensureRegistrationCharge(
    memberId: string,
    manager: EntityManager,
    actor: Actor = {},
  ): Promise<"created" | "skipped"> {
    const chargeRepo = manager.getRepository(Charge);
    const existing = await chargeRepo.findOne({
      where: { memberId, kind: ChargeKind.REGISTRATION, period: REGISTRATION_PERIOD },
    });
    if (existing) return "skipped";

    const member = await manager.getRepository(Member).findOneBy({ id: memberId });
    if (!member || member.status !== MemberStatus.ACTIVE || !member.isAthlete) {
      return "skipped";
    }

    const settings = await this.getSettings(manager);
    const amount = settings.registrationFeeCents;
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
        suggestedAmountCents: amount,
        amountCents: amount,
        amountOverridden: false,
        overrideReason: null,
        overriddenByUserId: null,
        prorationRatio: null,
        dueDate: todayLisbonDateString(),
        status: ChargeStatus.PENDING,
        waivedReason: null,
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
        action: "CHARGE_CREATED",
        entityType: "Charge",
        entityId: id,
        metadata: { auto: true, kind: ChargeKind.REGISTRATION, memberId, period: REGISTRATION_PERIOD },
      },
      manager,
    );
    return "created";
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

    const suggested = await this.suggestedMonthlyForMember(memberId, manager);
    let amount = suggested.suggestedAmountCents;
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
        dueDate: this.dueDateForMonthlyPeriod(period),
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
          prorated: prorationRatio != null,
          prorationRatio,
        },
      },
      manager,
    );
    return "created";
  }

  async ensureAthleteOnCreate(
    memberId: string,
    manager: EntityManager,
    actor: Actor = {},
  ): Promise<void> {
    if (!(await this.modules.isEnabled("payments"))) return;
    const member = await manager.getRepository(Member).findOneBy({ id: memberId });
    if (!member?.isAthlete || member.status !== MemberStatus.ACTIVE) return;
    await this.ensureRegistrationCharge(memberId, manager, actor);
    await this.ensureMonthlyCharge(memberId, lisbonDate().yearMonth, manager, actor);
  }

  /**
   * Daily / manual generation: per athlete, insert-or-ignore. One failure never aborts the rest.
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
   * On modality / price change: lock PENDING current-month monthly charges with zero payments
   * that are not overridden; update only amount columns; audit before/after.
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

      const suggested = await this.suggestedMonthlyForMember(memberId, em);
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
        const full = suggested.suggestedAmountCents;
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
   * Active athlete who just became active or just became an athlete.
   * No REGISTRATION charge at all → INSCRICAO only.
   * Otherwise, and only when reactivating, the INSC-YYYY-MM path (toggle inside).
   * Never both. Also ensures the current Lisbon month when missing.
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

    const anyRegistration = await manager.getRepository(Charge).findOne({
      where: { memberId, kind: ChargeKind.REGISTRATION },
    });
    if (!anyRegistration) {
      await this.ensureRegistrationCharge(memberId, manager, actor);
    } else if (options.reactivating) {
      await this.ensureRegistrationIfReactivate(memberId, manager, actor);
    }
    await this.ensureMonthlyCharge(memberId, lisbonDate().yearMonth, manager, actor);
  }

  /**
   * LEFT/PAUSED → ACTIVE with toggle on: create REGISTRATION with period INSC-YYYY-MM.
   * Toggle off: nothing. Never reuses INSCRICAO.
   */
  async ensureRegistrationIfReactivate(
    memberId: string,
    manager: EntityManager,
    actor: Actor = {},
  ): Promise<"created" | "skipped"> {
    if (!(await this.modules.isEnabled("payments"))) return "skipped";
    const settings = await this.getSettings(manager);
    if (!settings.chargeRegistrationOnReactivate) return "skipped";

    const member = await manager.getRepository(Member).findOneBy({ id: memberId });
    if (!member || member.status !== MemberStatus.ACTIVE || !member.isAthlete) {
      return "skipped";
    }

    const period = reactivationRegistrationPeriod();
    const chargeRepo = manager.getRepository(Charge);
    const existing = await chargeRepo.findOne({
      where: { memberId, kind: ChargeKind.REGISTRATION, period },
    });
    if (existing) return "skipped";

    const amount = settings.registrationFeeCents;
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
        period,
        suggestedAmountCents: amount,
        amountCents: amount,
        amountOverridden: false,
        overrideReason: null,
        overriddenByUserId: null,
        prorationRatio: null,
        dueDate: todayLisbonDateString(),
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
          kind: ChargeKind.REGISTRATION,
          memberId,
          period,
          reactivation: true,
        },
      },
      manager,
    );
    return "created";
  }
}
