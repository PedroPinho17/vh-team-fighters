import { Inject, Injectable } from "@nestjs/common";
import { InjectRepository } from "@nestjs/typeorm";
import {
  Charge,
  ChargeStatus,
  Enrollment,
  EnrollmentStatus,
  Member,
  MemberModality,
  MemberStatus,
  Modality,
  Payment,
} from "@vh/database";
import { Repository } from "typeorm";
import { BillingAutomationService } from "../billing/billing-automation.service";
import { lisbonDate, overdueBeforeDate, todayLisbonDateString } from "../billing/billing.utils";
import { lisbonTs } from "../common/lisbon-sql";
import {
  monthEndExclusiveIso,
  monthStartIso,
  monthWindowKeys,
  onTimePaymentRate,
  parseAnalyticsMonths,
  type AnalyticsMonths,
} from "./analytics.helpers";

export type ClubAnalyticsKpis = {
  activeAthletes: number;
  activeAthletesDelta: number;
  revenueCollectedCents: number;
  onTimePaymentRate: number | null;
  pendingOverdueCents: number;
};

export type AthleteGrowthPoint = {
  period: string;
  newAthletes: number;
  activeCumulative: number;
};

export type RevenueBreakdownPoint = {
  period: string;
  paidCents: number;
  pendingCents: number;
  overdueCents: number;
};

export type ModalityShare = {
  name: string;
  count: number;
  percent: number;
};

export type RetentionBreakdown = {
  active: number;
  inactive: number;
  suspended: number;
  enrollmentsConverted: number;
  enrollmentsPending: number;
};

export type ClubAnalyticsResponse = {
  months: AnalyticsMonths;
  currentPeriod: string;
  kpis: ClubAnalyticsKpis;
  athleteGrowth: AthleteGrowthPoint[];
  revenueBreakdown: RevenueBreakdownPoint[];
  athletesByModality: ModalityShare[];
  retention: RetentionBreakdown;
};

const JOINED_ON = `COALESCE(m."joinedAt", (${lisbonTs('m."createdAt"')})::date)`;

@Injectable()
export class AnalyticsService {
  constructor(
    @InjectRepository(Member) private readonly members: Repository<Member>,
    @InjectRepository(Payment) private readonly payments: Repository<Payment>,
    @InjectRepository(Charge) private readonly charges: Repository<Charge>,
    @InjectRepository(Modality) private readonly modalities: Repository<Modality>,
    @InjectRepository(Enrollment) private readonly enrollments: Repository<Enrollment>,
    @Inject(BillingAutomationService) private readonly automation: BillingAutomationService,
  ) {}

  async getClubAnalytics(monthsRaw?: string, now = new Date()): Promise<ClubAnalyticsResponse> {
    const months = parseAnalyticsMonths(monthsRaw);
    const periods = monthWindowKeys(months, now);
    const currentPeriod = periods[periods.length - 1]!;
    const today = todayLisbonDateString(now);
    const monthStart = monthStartIso(currentPeriod);
    const monthEnd = monthEndExclusiveIso(currentPeriod);
    const graceDays = (await this.automation.getSettings())?.graceDaysBeforeOverdue ?? 0;
    const overdueBefore = overdueBeforeDate(today, graceDays);
    const windowStart = monthStartIso(periods[0]!);

    const activeAthletes = await this.countActiveAthletes();
    const joinedThisMonth = await this.countAthletesJoinedInRange(monthStart, monthEnd);
    const leftOrPausedThisMonth = await this.countAthletesLeftOrPausedSince(monthStart);
    const revenueCollectedCents = await this.sumPaymentsInRange(monthStart, monthEnd);
    const onTimeCounts = await this.onTimeCounts(overdueBefore);
    const pendingOverdueCents = await this.sumPendingOverdueCents(overdueBefore);
    const growthRows = await this.newAthletesByMonth(windowStart);
    const leftByMonth = await this.leftAthletesByMonth(windowStart);
    const paidByMonth = await this.paymentsByMonth(windowStart);
    const unpaidByDueMonth = await this.unpaidByDueMonth(windowStart, overdueBefore);
    const modalityRows = await this.athletesByModality();
    const retention = await this.memberStatusBreakdown();
    const enrollmentCounts = await this.enrollmentConversionCounts();
    const beforeWindow = await this.countAthletesJoinedBefore(windowStart);

    const activeAthletesDelta = joinedThisMonth - leftOrPausedThisMonth;
    const growthMap = new Map(growthRows.map((r) => [r.period, r.count]));
    const leftMap = new Map(leftByMonth.map((r) => [r.period, r.count]));
    const paidMap = new Map(paidByMonth.map((r) => [r.period, r.cents]));
    const unpaidMap = new Map(
      unpaidByDueMonth.map((r) => [r.period, { pending: r.pendingCents, overdue: r.overdueCents }]),
    );

    let running = beforeWindow;

    const athleteGrowth: AthleteGrowthPoint[] = periods.map((period) => {
      const neu = growthMap.get(period) ?? 0;
      const left = leftMap.get(period) ?? 0;
      running += neu - left;
      return {
        period,
        newAthletes: neu,
        activeCumulative: Math.max(0, running),
      };
    });

    const revenueBreakdown: RevenueBreakdownPoint[] = periods.map((period) => {
      const unpaid = unpaidMap.get(period) ?? { pending: 0, overdue: 0 };
      return {
        period,
        paidCents: paidMap.get(period) ?? 0,
        pendingCents: unpaid.pending,
        overdueCents: unpaid.overdue,
      };
    });

    const modalityTotal = modalityRows.reduce((s, r) => s + r.count, 0);
    const athletesByModality: ModalityShare[] = modalityRows.map((r) => ({
      name: r.name,
      count: r.count,
      percent: modalityTotal > 0 ? Math.round((1000 * r.count) / modalityTotal) / 10 : 0,
    }));

    return {
      months,
      currentPeriod,
      kpis: {
        activeAthletes,
        activeAthletesDelta,
        revenueCollectedCents,
        onTimePaymentRate: onTimePaymentRate(onTimeCounts.paidOnTime, onTimeCounts.overdue),
        pendingOverdueCents,
      },
      athleteGrowth,
      revenueBreakdown,
      athletesByModality,
      retention: {
        active: retention.active,
        inactive: retention.inactive,
        suspended: retention.suspended,
        enrollmentsConverted: enrollmentCounts.converted,
        enrollmentsPending: enrollmentCounts.pending,
      },
    };
  }

  private countActiveAthletes(): Promise<number> {
    return this.members.count({
      where: { isAthlete: true, status: MemberStatus.ACTIVE },
    });
  }

  private async countAthletesJoinedInRange(start: string, endExclusive: string): Promise<number> {
    const row = await this.members
      .createQueryBuilder("m")
      .select("COUNT(*)", "count")
      .where("m.isAthlete = true")
      .andWhere(`${JOINED_ON} >= :start`, { start })
      .andWhere(`${JOINED_ON} < :end`, { end: endExclusive })
      .getRawOne<{ count: string }>();
    return Number(row?.count ?? 0);
  }

  private async countAthletesJoinedBefore(before: string): Promise<number> {
    const row = await this.members
      .createQueryBuilder("m")
      .select("COUNT(*)", "count")
      .where("m.isAthlete = true")
      .andWhere(`${JOINED_ON} < :before`, { before })
      .andWhere("m.status = :active", { active: MemberStatus.ACTIVE })
      .getRawOne<{ count: string }>();
    return Number(row?.count ?? 0);
  }

  private async countAthletesLeftOrPausedSince(since: string): Promise<number> {
    const row = await this.members
      .createQueryBuilder("m")
      .select("COUNT(*)", "count")
      .where("m.isAthlete = true")
      .andWhere("m.status IN (:...statuses)", {
        statuses: [MemberStatus.PAUSED, MemberStatus.LEFT],
      })
      .andWhere(`m."leftAt" >= :since::date`, { since })
      .getRawOne<{ count: string }>();
    return Number(row?.count ?? 0);
  }

  private async sumPaymentsInRange(start: string, endExclusive: string): Promise<number> {
    const row = await this.payments
      .createQueryBuilder("p")
      .select(`COALESCE(SUM(p."amountCents"), 0)`, "cents")
      .where(`${lisbonTs('p."paidAt"')} >= :start::timestamp`, { start })
      .andWhere(`${lisbonTs('p."paidAt"')} < :end::timestamp`, { end: endExclusive })
      .getRawOne<{ cents: string }>();
    return Number(row?.cents ?? 0);
  }

  private async onTimeCounts(
    overdueBefore: string,
  ): Promise<{ paidOnTime: number; overdue: number }> {
    const row = await this.charges
      .createQueryBuilder("c")
      .select(
        `COALESCE(SUM(CASE WHEN c.status = 'PAID' AND COALESCE((SELECT MAX(${lisbonTs('pay."paidAt"')})::date FROM "Payment" pay WHERE pay."chargeId" = c.id), c."dueDate") <= c."dueDate" THEN 1 ELSE 0 END), 0)`,
        "paidOnTime",
      )
      .addSelect(
        `COALESCE(SUM(CASE WHEN c.status IN ('PENDING','PARTIAL') AND c."dueDate" < :overdueBefore THEN 1 ELSE 0 END), 0)`,
        "overdue",
      )
      .where("c.status <> :waived", { waived: ChargeStatus.WAIVED })
      .setParameter("overdueBefore", overdueBefore)
      .getRawOne<{ paidOnTime: string; overdue: string }>();
    return {
      paidOnTime: Number(row?.paidOnTime ?? 0),
      overdue: Number(row?.overdue ?? 0),
    };
  }

  private async sumPendingOverdueCents(overdueBefore: string): Promise<number> {
    const paidSql = `COALESCE((SELECT SUM(pay."amountCents") FROM "Payment" pay WHERE pay."chargeId" = c.id), 0)`;
    const row = await this.charges
      .createQueryBuilder("c")
      .select(
        `COALESCE(SUM(CASE WHEN c.status IN ('PENDING','PARTIAL') AND c."dueDate" < :overdueBefore THEN c."amountCents" - ${paidSql} ELSE 0 END), 0)`,
        "cents",
      )
      .setParameter("overdueBefore", overdueBefore)
      .getRawOne<{ cents: string }>();
    return Math.max(0, Number(row?.cents ?? 0));
  }

  private async newAthletesByMonth(
    windowStart: string,
  ): Promise<Array<{ period: string; count: number }>> {
    // Group by the expression (not the alias): PostgreSQL resolves "period" to a column when one exists.
    const periodExpr = `to_char(${JOINED_ON}, 'YYYY-MM')`;
    const rows = await this.members
      .createQueryBuilder("m")
      .select(periodExpr, "period")
      .addSelect("COUNT(*)", "count")
      .where("m.isAthlete = true")
      .andWhere(`${JOINED_ON} >= :windowStart`, { windowStart })
      .groupBy(periodExpr)
      .getRawMany<{ period: string; count: string }>();
    return rows.map((r) => ({ period: r.period, count: Number(r.count) }));
  }

  private async leftAthletesByMonth(
    windowStart: string,
  ): Promise<Array<{ period: string; count: number }>> {
    // «Saídas por mês»: the dedicated exit date, not updatedAt (which any later edit moves).
    const periodExpr = `to_char(m."leftAt", 'YYYY-MM')`;
    const rows = await this.members
      .createQueryBuilder("m")
      .select(periodExpr, "period")
      .addSelect("COUNT(*)", "count")
      .where("m.isAthlete = true")
      .andWhere("m.status IN (:...statuses)", {
        statuses: [MemberStatus.PAUSED, MemberStatus.LEFT],
      })
      .andWhere(`m."leftAt" >= :windowStart::date`, { windowStart })
      .groupBy(periodExpr)
      .getRawMany<{ period: string; count: string }>();
    return rows.map((r) => ({ period: r.period, count: Number(r.count) }));
  }

  private async paymentsByMonth(
    windowStart: string,
  ): Promise<Array<{ period: string; cents: number }>> {
    const periodExpr = `to_char(${lisbonTs('p."paidAt"')}, 'YYYY-MM')`;
    const rows = await this.payments
      .createQueryBuilder("p")
      .select(periodExpr, "period")
      .addSelect(`COALESCE(SUM(p."amountCents"), 0)`, "cents")
      .where(`${lisbonTs('p."paidAt"')} >= :windowStart::timestamp`, { windowStart })
      .groupBy(periodExpr)
      .getRawMany<{ period: string; cents: string }>();
    return rows.map((r) => ({ period: r.period, cents: Number(r.cents) }));
  }

  private async unpaidByDueMonth(
    windowStart: string,
    overdueBefore: string,
  ): Promise<Array<{ period: string; pendingCents: number; overdueCents: number }>> {
    const paidSql = `COALESCE((SELECT SUM(pay."amountCents") FROM "Payment" pay WHERE pay."chargeId" = c.id), 0)`;
    const remaining = `c."amountCents" - ${paidSql}`;
    // Must group by the to_char expression: alias "period" collides with Charge.period (PG 42803).
    const periodExpr = `to_char(c."dueDate", 'YYYY-MM')`;
    const rows = await this.charges
      .createQueryBuilder("c")
      .select(periodExpr, "period")
      .addSelect(
        `COALESCE(SUM(CASE WHEN c.status IN ('PENDING','PARTIAL') AND c."dueDate" >= :overdueBefore THEN GREATEST(${remaining}, 0) ELSE 0 END), 0)`,
        "pendingCents",
      )
      .addSelect(
        `COALESCE(SUM(CASE WHEN c.status IN ('PENDING','PARTIAL') AND c."dueDate" < :overdueBefore THEN GREATEST(${remaining}, 0) ELSE 0 END), 0)`,
        "overdueCents",
      )
      .where("c.status IN (:...unpaid)", {
        unpaid: [ChargeStatus.PENDING, ChargeStatus.PARTIAL],
      })
      .andWhere(`c."dueDate" >= :windowStart`, { windowStart })
      .setParameter("overdueBefore", overdueBefore)
      .groupBy(periodExpr)
      .getRawMany<{ period: string; pendingCents: string; overdueCents: string }>();
    return rows.map((r) => ({
      period: r.period,
      pendingCents: Number(r.pendingCents),
      overdueCents: Number(r.overdueCents),
    }));
  }

  private async athletesByModality(): Promise<Array<{ name: string; count: number }>> {
    const rows = await this.modalities
      .createQueryBuilder("mod")
      .leftJoin(
        MemberModality,
        "mm",
        `mm."modalityId" = mod.id AND mm."endedAt" IS NULL`,
      )
      .leftJoin(
        Member,
        "mem",
        `mem.id = mm."memberId" AND mem."isAthlete" = true AND mem.status = :active`,
        { active: MemberStatus.ACTIVE },
      )
      .select("mod.name", "name")
      .addSelect("COUNT(mem.id)", "count")
      .groupBy("mod.id")
      .addGroupBy("mod.name")
      .having("COUNT(mem.id) > 0")
      .orderBy("COUNT(mem.id)", "DESC")
      .addOrderBy("mod.name", "ASC")
      .getRawMany<{ name: string; count: string }>();
    return rows.map((r) => ({ name: r.name, count: Number(r.count) }));
  }

  private async memberStatusBreakdown(): Promise<{
    active: number;
    inactive: number;
    suspended: number;
  }> {
    const rows = await this.members
      .createQueryBuilder("m")
      .select("m.status", "status")
      .addSelect("COUNT(*)", "count")
      .where("m.isAthlete = true")
      .groupBy("m.status")
      .getRawMany<{ status: MemberStatus; count: string }>();
    const map = Object.fromEntries(rows.map((r) => [r.status, Number(r.count)])) as Partial<
      Record<MemberStatus, number>
    >;
    return {
      active: map[MemberStatus.ACTIVE] ?? 0,
      suspended: map[MemberStatus.PAUSED] ?? 0,
      inactive: map[MemberStatus.LEFT] ?? 0,
    };
  }

  private async enrollmentConversionCounts(): Promise<{ converted: number; pending: number }> {
    const [convertedRow, pendingRow] = await Promise.all([
      this.members
        .createQueryBuilder("m")
        .select("COUNT(*)", "count")
        .where(`m."enrollmentId" IS NOT NULL`)
        .getRawOne<{ count: string }>(),
      this.enrollments
        .createQueryBuilder("e")
        .select("COUNT(*)", "count")
        .where("e.status IN (:...pending)", {
          pending: [EnrollmentStatus.NEW, EnrollmentStatus.SENT, EnrollmentStatus.FAILED],
        })
        .andWhere(`e."erasedAt" IS NULL`)
        .getRawOne<{ count: string }>(),
    ]);
    return {
      converted: Number(convertedRow?.count ?? 0),
      pending: Number(pendingRow?.count ?? 0),
    };
  }
}

/** Exported for unit tests that avoid spinning the Nest container. */
export function buildEmptyClubAnalytics(months: AnalyticsMonths = 12): ClubAnalyticsResponse {
  const periods = monthWindowKeys(months);
  const { yearMonth } = lisbonDate();
  return {
    months,
    currentPeriod: yearMonth,
    kpis: {
      activeAthletes: 0,
      activeAthletesDelta: 0,
      revenueCollectedCents: 0,
      onTimePaymentRate: null,
      pendingOverdueCents: 0,
    },
    athleteGrowth: periods.map((period) => ({
      period,
      newAthletes: 0,
      activeCumulative: 0,
    })),
    revenueBreakdown: periods.map((period) => ({
      period,
      paidCents: 0,
      pendingCents: 0,
      overdueCents: 0,
    })),
    athletesByModality: [],
    retention: {
      active: 0,
      inactive: 0,
      suspended: 0,
      enrollmentsConverted: 0,
      enrollmentsPending: 0,
    },
  };
}
