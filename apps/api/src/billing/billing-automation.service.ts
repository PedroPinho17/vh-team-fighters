import { Inject, Injectable, Logger } from "@nestjs/common";
import { InjectDataSource, InjectRepository } from "@nestjs/typeorm";
import {
  BillingSettings,
  Charge,
  ChargeKind,
  ChargeStatus,
  Member,
  MemberModality,
  MemberStatus,
  REGISTRATION_PERIOD,
} from "@vh/database";
import { calculateMonthlyFeeCents, type MonthlyFeeResult } from "@vh/shared";
import { DataSource, EntityManager, In, Repository } from "typeorm";
import { AuditService } from "./audit.service";
import type { Actor } from "../charges/charges.service";
import { lisbonYearMonth } from "../members/period-payment";

export const DEFAULT_MONTHLY_DUE_DAY = 8;

@Injectable()
export class BillingAutomationService {
  private readonly logger = new Logger(BillingAutomationService.name);

  constructor(
    @InjectDataSource() private readonly dataSource: DataSource,
    @InjectRepository(BillingSettings)
    private readonly billingSettings: Repository<BillingSettings>,
    @InjectRepository(Member) private readonly members: Repository<Member>,
    @Inject(AuditService) private readonly audit: AuditService,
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

  dueDateForMonthlyPeriod(period: string, dueDay = DEFAULT_MONTHLY_DUE_DAY): string {
    const m = /^(\d{4})-(\d{2})$/.exec(period);
    if (!m) throw new Error(`Invalid monthly period: ${period}`);
    const day = String(Math.min(Math.max(dueDay, 1), 28)).padStart(2, "0");
    return `${m[1]}-${m[2]}-${day}`;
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

    const settings = await this.getSettings(manager);
    const amount = settings.registrationFeeCents;
    const saved = await chargeRepo.save(
      chargeRepo.create({
        memberId,
        planId: null,
        kind: ChargeKind.REGISTRATION,
        period: REGISTRATION_PERIOD,
        suggestedAmountCents: amount,
        amountCents: amount,
        amountOverridden: false,
        overrideReason: null,
        overriddenByUserId: null,
        dueDate: new Date().toISOString().slice(0, 10),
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
        metadata: { auto: true, kind: ChargeKind.REGISTRATION, memberId },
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
    const amount = suggested.suggestedAmountCents;
    const saved = await chargeRepo.save(
      chargeRepo.create({
        memberId,
        planId: null,
        kind: ChargeKind.MONTHLY,
        period,
        suggestedAmountCents: amount,
        amountCents: amount,
        amountOverridden: false,
        overrideReason: null,
        overriddenByUserId: null,
        dueDate: this.dueDateForMonthlyPeriod(period),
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
        metadata: { auto: true, kind: ChargeKind.MONTHLY, period, memberId },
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
    const member = await manager.getRepository(Member).findOneBy({ id: memberId });
    if (!member?.isAthlete) return;
    await this.ensureRegistrationCharge(memberId, manager, actor);
    await this.ensureMonthlyCharge(memberId, lisbonYearMonth(), manager, actor);
  }

  async ensureAllMonthlyCharges(
    period?: string,
    actor: Actor = {},
  ): Promise<{ period: string; created: number; skipped: number }> {
    const target = period?.trim() || lisbonYearMonth();
    const athletes = await this.members.find({
      where: { status: MemberStatus.ACTIVE, isAthlete: true },
      select: ["id"],
    });

    let created = 0;
    let skipped = 0;
    await this.dataSource.transaction(async (manager) => {
      for (const { id } of athletes) {
        const result = await this.ensureMonthlyCharge(id, target, manager, actor);
        if (result === "created") created += 1;
        else skipped += 1;
      }
      await this.audit.record(
        {
          actorUserId: actor.id ?? null,
          actorRole: actor.role ?? null,
          action: "CHARGES_GENERATED",
          entityType: "Charge",
          metadata: {
            period: target,
            kind: ChargeKind.MONTHLY,
            created,
            skipped,
            automated: true,
          },
        },
        manager,
      );
    });

    this.logger.log(
      `Monthly charges for ${target}: created=${created}, skipped=${skipped} (${athletes.length} athletes)`,
    );
    return { period: target, created, skipped };
  }

  async recomputeCurrentMonthly(memberId: string, manager?: EntityManager): Promise<number> {
    const run = async (em: EntityManager) => {
      const period = lisbonYearMonth();
      const chargeRepo = em.getRepository(Charge);
      const charges = await chargeRepo.find({
        where: {
          memberId,
          kind: ChargeKind.MONTHLY,
          period,
          status: In([ChargeStatus.PENDING, ChargeStatus.PARTIAL]),
        },
      });
      if (!charges.length) return 0;
      const suggested = await this.suggestedMonthlyForMember(memberId, em);
      let updated = 0;
      for (const charge of charges) {
        charge.suggestedAmountCents = suggested.suggestedAmountCents;
        if (!charge.amountOverridden) {
          charge.amountCents = suggested.suggestedAmountCents;
        }
        await chargeRepo.save(charge);
        updated += 1;
      }
      return updated;
    };
    if (manager) return run(manager);
    return this.dataSource.transaction(run);
  }

  async ensureRegistrationIfReactivate(
    memberId: string,
    manager: EntityManager,
    actor: Actor = {},
  ): Promise<void> {
    const settings = await this.getSettings(manager);
    if (!settings.chargeRegistrationOnReactivate) return;
    await this.ensureRegistrationCharge(memberId, manager, actor);
  }
}