import { BadRequestException, Inject, Injectable } from "@nestjs/common";
import { InjectRepository } from "@nestjs/typeorm";
import { In, Repository } from "typeorm";
import {
  Charge,
  ChargeStatus,
  Enrollment,
  Member,
  MemberStatus,
  Payment,
  Plan,
  PlanKind,
} from "@vh/database";
import {
  isChargeOverdue,
  remainingCents,
  todayUtcDateString,
} from "../billing/billing.utils";
import { enabledKinds } from "../billing/module-access";
import { escapeLike } from "../billing/pagination";
import { ModulesService } from "../modules/modules.service";
import {
  optionalKind,
  optionalLimit,
  optionalPeriod,
  parseMonthRange,
  requireName,
  resolveKinds,
} from "./assistant-args";
import {
  isAssistantToolName,
  type AssistantToolName,
} from "./assistant-tool-defs";
import { assertNoPii, eurosFromCents } from "./pii";
import {
  MEMBER_MATCH_CAP,
  TOOL_ROW_CAP,
  type ToolExecution,
} from "./assistant.types";

const UNPAID: ChargeStatus[] = [ChargeStatus.PENDING, ChargeStatus.PARTIAL];

@Injectable()
export class AssistantToolsService {
  constructor(
    @InjectRepository(Charge) private readonly charges: Repository<Charge>,
    @InjectRepository(Member) private readonly members: Repository<Member>,
    @InjectRepository(Payment) private readonly payments: Repository<Payment>,
    @InjectRepository(Plan) private readonly plans: Repository<Plan>,
    @InjectRepository(Enrollment) private readonly enrollments: Repository<Enrollment>,
    @Inject(ModulesService) private readonly modules: ModulesService,
  ) {}

  async enabledPlanKinds(): Promise<PlanKind[]> {
    const [payments, membership] = await Promise.all([
      this.modules.isEnabled("payments"),
      this.modules.isEnabled("membership"),
    ]);
    return enabledKinds({ payments, membership });
  }

  async execute(name: string, args: Record<string, unknown>): Promise<ToolExecution> {
    if (!isAssistantToolName(name)) {
      throw new BadRequestException(`Ferramenta desconhecida: ${name}`);
    }
    const enabled = await this.enabledPlanKinds();
    const result = await this.dispatch(name, args, enabled);
    assertNoPii(result.forLlm, name);
    return result;
  }

  private async dispatch(
    name: AssistantToolName,
    args: Record<string, unknown>,
    enabled: PlanKind[],
  ): Promise<ToolExecution> {
    switch (name) {
      case "getPaymentSummary":
        return this.getPaymentSummary(args, enabled);
      case "listUnpaidMembers":
        return this.listUnpaidMembers(args, enabled, false);
      case "listOverdueMembers":
        return this.listUnpaidMembers(args, enabled, true);
      case "getMemberStatus":
        return this.getMemberStatus(args, enabled);
      case "countActiveMembers":
        return this.countActiveMembers(args, enabled);
      case "getRevenueByMonth":
        return this.getRevenueByMonth(args, enabled);
      case "listRecentEnrollments":
        return this.listRecentEnrollments(args);
      default: {
        const _exhaustive: never = name;
        throw new BadRequestException(`Ferramenta não implementada: ${_exhaustive}`);
      }
    }
  }

  private async getPaymentSummary(
    args: Record<string, unknown>,
    enabled: PlanKind[],
  ): Promise<ToolExecution> {
    const period = optionalPeriod(args.period);
    const kind = optionalKind(args.kind, enabled);
    const kinds = resolveKinds(kind, enabled);
    const today = todayUtcDateString();
    const paidSql = `COALESCE((SELECT SUM(p."amountCents") FROM "Payment" p WHERE p."chargeId" = c."id"), 0)`;

    const qb = this.charges
      .createQueryBuilder("c")
      .select("COUNT(*)", "count")
      .addSelect("COALESCE(SUM(c.amountCents), 0)", "amountCents")
      .addSelect(`COALESCE(SUM(${paidSql}), 0)`, "paidCents")
      .addSelect(
        `COALESCE(SUM(CASE WHEN c.status IN ('PENDING','PARTIAL') THEN c.amountCents - ${paidSql} ELSE 0 END), 0)`,
        "outstandingCents",
      )
      .addSelect(
        `COALESCE(SUM(CASE WHEN c.status IN ('PENDING','PARTIAL') AND c.dueDate < :today THEN 1 ELSE 0 END), 0)`,
        "overdueCount",
      )
      .addSelect(
        `COALESCE(SUM(CASE WHEN c.status IN ('PENDING','PARTIAL') AND c.dueDate < :today THEN c.amountCents - ${paidSql} ELSE 0 END), 0)`,
        "overdueCents",
      )
      .addSelect(
        `COALESCE(SUM(CASE WHEN c.status = 'PAID' THEN 1 ELSE 0 END), 0)`,
        "paidCount",
      )
      .addSelect(
        `COALESCE(SUM(CASE WHEN c.status IN ('PENDING','PARTIAL') THEN 1 ELSE 0 END), 0)`,
        "pendingCount",
      )
      .where("c.kind IN (:...kinds)", { kinds })
      .andWhere("c.status <> :waived", { waived: ChargeStatus.WAIVED })
      .setParameter("today", today);
    if (period) qb.andWhere("c.period = :period", { period });

    const raw = await qb.getRawOne<{
      count: string;
      amountCents: string;
      paidCents: string;
      outstandingCents: string;
      overdueCount: string;
      overdueCents: string;
      paidCount: string;
      pendingCount: string;
    }>();

    const summary = {
      period: period ?? null,
      kind: kind ?? null,
      expectedCount: Number(raw?.count ?? 0),
      expectedEuros: eurosFromCents(Number(raw?.amountCents ?? 0)),
      paidCount: Number(raw?.paidCount ?? 0),
      paidEuros: eurosFromCents(Number(raw?.paidCents ?? 0)),
      pendingCount: Number(raw?.pendingCount ?? 0),
      pendingEuros: eurosFromCents(Number(raw?.outstandingCents ?? 0)),
      overdueCount: Number(raw?.overdueCount ?? 0),
      overdueEuros: eurosFromCents(Number(raw?.overdueCents ?? 0)),
    };

    return {
      forLlm: summary,
      table: {
        title: "Resumo de pagamentos",
        columns: ["Métrica", "Contagem", "Valor (€)"],
        rows: [
          { Métrica: "Previsto", Contagem: summary.expectedCount, "Valor (€)": summary.expectedEuros },
          { Métrica: "Pago", Contagem: summary.paidCount, "Valor (€)": summary.paidEuros },
          { Métrica: "Pendente", Contagem: summary.pendingCount, "Valor (€)": summary.pendingEuros },
          { Métrica: "Em atraso", Contagem: summary.overdueCount, "Valor (€)": summary.overdueEuros },
        ],
      },
    };
  }

  private async listUnpaidMembers(
    args: Record<string, unknown>,
    enabled: PlanKind[],
    overdueOnly: boolean,
  ): Promise<ToolExecution> {
    const period = overdueOnly ? undefined : optionalPeriod(args.period);
    const kind = optionalKind(args.kind, enabled);
    const kinds = resolveKinds(kind, enabled);
    const today = todayUtcDateString();

    const qb = this.charges
      .createQueryBuilder("c")
      .leftJoinAndSelect("c.member", "m")
      .leftJoinAndSelect("c.plan", "p")
      .where("c.kind IN (:...kinds)", { kinds })
      .andWhere("c.status IN (:...statuses)", { statuses: UNPAID });
    if (period) qb.andWhere("c.period = :period", { period });
    if (overdueOnly) qb.andWhere("c.dueDate < :today", { today });
    qb.orderBy("c.dueDate", "ASC").addOrderBy("m.fullName", "ASC").take(TOOL_ROW_CAP);

    const charges = await qb.getMany();
    const paidMap = await this.paidMap(charges.map((c) => c.id));

    const rows = charges.map((c) => {
      const paid = paidMap.get(c.id) ?? 0;
      const remaining = remainingCents(c.amountCents, paid);
      const overdue = isChargeOverdue(c.status, c.dueDate, today);
      return {
        name: c.member?.fullName ?? "—",
        memberNumber: c.member?.memberNumber ?? null,
        kind: c.kind,
        planName: c.plan?.name ?? "—",
        period: c.period,
        amountEuros: eurosFromCents(c.amountCents),
        remainingEuros: eurosFromCents(remaining),
        dueDate: c.dueDate,
        isOverdue: overdue,
      };
    });

    const title = overdueOnly ? "Cobranças em atraso" : "Cobranças por pagar";
    return {
      forLlm: { count: rows.length, cappedAt: TOOL_ROW_CAP, items: rows },
      table: {
        title,
        columns: [
          "Nome",
          "N.º Sócio",
          "Tipo",
          "Plano",
          "Período",
          "Valor (€)",
          "Em falta (€)",
          "Vencimento",
          "Em atraso",
        ],
        rows: rows.map((r) => ({
          Nome: r.name,
          "N.º Sócio": r.memberNumber,
          Tipo: r.kind === PlanKind.TRAINING ? "Mensalidade" : "Quota",
          Plano: r.planName,
          Período: r.period,
          "Valor (€)": r.amountEuros,
          "Em falta (€)": r.remainingEuros,
          Vencimento: r.dueDate,
          "Em atraso": r.isOverdue,
        })),
      },
    };
  }

  private async getMemberStatus(
    args: Record<string, unknown>,
    enabled: PlanKind[],
  ): Promise<ToolExecution> {
    const name = requireName(args.name);
    if (!enabled.length) {
      return {
        forLlm: { matches: [], note: "Módulos de faturação desactivados." },
        table: { title: "Membros", columns: ["Nome"], rows: [] },
      };
    }

    const members = await this.members
      .createQueryBuilder("m")
      .where("m.fullName ILIKE :q ESCAPE '\\'", { q: `%${escapeLike(name)}%` })
      .andWhere(
        enabled.includes(PlanKind.TRAINING) && enabled.includes(PlanKind.MEMBERSHIP)
          ? "(m.isAthlete = true OR m.isMember = true)"
          : enabled.includes(PlanKind.TRAINING)
            ? "m.isAthlete = true"
            : "m.isMember = true",
      )
      .orderBy("m.fullName", "ASC")
      .take(MEMBER_MATCH_CAP)
      .getMany();

    const planIds = [
      ...new Set(
        members.flatMap((m) => [m.trainingPlanId, m.membershipPlanId]).filter(Boolean) as string[],
      ),
    ];
    const planMap = new Map(
      (planIds.length ? await this.plans.findBy({ id: In(planIds) }) : []).map((p) => [p.id, p]),
    );

    const matches = [];
    for (const m of members) {
      const recentCharges = await this.charges.find({
        where: { memberId: m.id, kind: In(enabled) },
        order: { dueDate: "DESC" },
        take: 5,
      });
      const paidMap = await this.paidMap(recentCharges.map((c) => c.id));
      const today = todayUtcDateString();
      matches.push({
        name: m.fullName,
        memberNumber: m.memberNumber,
        status: m.status,
        isAthlete: m.isAthlete,
        isMember: m.isMember,
        trainingPlan: m.trainingPlanId ? planMap.get(m.trainingPlanId)?.name ?? null : null,
        membershipPlan: m.membershipPlanId
          ? planMap.get(m.membershipPlanId)?.name ?? null
          : null,
        recentCharges: recentCharges.map((c) => ({
          kind: c.kind,
          period: c.period,
          status: c.status,
          amountEuros: eurosFromCents(c.amountCents),
          remainingEuros: eurosFromCents(remainingCents(c.amountCents, paidMap.get(c.id) ?? 0)),
          dueDate: c.dueDate,
          isOverdue: isChargeOverdue(c.status, c.dueDate, today),
        })),
      });
    }

    return {
      forLlm: { query: name, matches },
      table: {
        title: `Membros encontrados (${matches.length})`,
        columns: ["Nome", "N.º Sócio", "Estado", "Atleta", "Sócio", "Plano treino", "Plano quota"],
        rows: matches.map((m) => ({
          Nome: m.name,
          "N.º Sócio": m.memberNumber,
          Estado: m.status,
          Atleta: m.isAthlete,
          Sócio: m.isMember,
          "Plano treino": m.trainingPlan,
          "Plano quota": m.membershipPlan,
        })),
      },
    };
  }

  private async countActiveMembers(
    args: Record<string, unknown>,
    enabled: PlanKind[],
  ): Promise<ToolExecution> {
    const kind = optionalKind(args.kind, enabled);

    let athletes = 0;
    let socios = 0;
    let both = 0;

    if (enabled.includes(PlanKind.TRAINING) && (!kind || kind === PlanKind.TRAINING)) {
      athletes = await this.members.count({
        where: { status: MemberStatus.ACTIVE, isAthlete: true },
      });
    }
    if (enabled.includes(PlanKind.MEMBERSHIP) && (!kind || kind === PlanKind.MEMBERSHIP)) {
      socios = await this.members.count({
        where: { status: MemberStatus.ACTIVE, isMember: true },
      });
    }
    if (enabled.includes(PlanKind.TRAINING) && enabled.includes(PlanKind.MEMBERSHIP) && !kind) {
      both = await this.members.count({
        where: { status: MemberStatus.ACTIVE, isAthlete: true, isMember: true },
      });
    }

    const summary = {
      activeAthletes: athletes,
      activeMembers: socios,
      both,
      filteredKind: kind ?? null,
    };

    return {
      forLlm: summary,
      table: {
        title: "Contagem de membros ativos",
        columns: ["Grupo", "Total"],
        rows: [
          { Grupo: "Atletas ativos", Total: summary.activeAthletes },
          { Grupo: "Sócios ativos", Total: summary.activeMembers },
          { Grupo: "Atleta e sócio", Total: summary.both },
        ],
      },
    };
  }

  private async getRevenueByMonth(
    args: Record<string, unknown>,
    enabled: PlanKind[],
  ): Promise<ToolExecution> {
    const { from, to } = parseMonthRange(args.from, args.to);
    const kind = optionalKind(args.kind, enabled);
    const kinds = resolveKinds(kind, enabled);

    const raw = await this.payments
      .createQueryBuilder("p")
      .innerJoin("p.charge", "c")
      .select(`to_char(p."paidAt" AT TIME ZONE 'UTC', 'YYYY-MM')`, "month")
      .addSelect("COALESCE(SUM(p.amountCents), 0)", "amountCents")
      .addSelect("COUNT(*)", "paymentCount")
      .where("c.kind IN (:...kinds)", { kinds })
      .andWhere(`to_char(p."paidAt" AT TIME ZONE 'UTC', 'YYYY-MM') BETWEEN :from AND :to`, {
        from,
        to,
      })
      .groupBy("month")
      .orderBy("month", "ASC")
      .getRawMany<{ month: string; amountCents: string; paymentCount: string }>();

    const items = raw.map((r) => ({
      month: r.month,
      paymentCount: Number(r.paymentCount),
      amountEuros: eurosFromCents(Number(r.amountCents)),
      amountCents: Number(r.amountCents),
    }));

    return {
      forLlm: {
        from,
        to,
        kind: kind ?? null,
        items: items.map(({ month, paymentCount, amountEuros }) => ({
          month,
          paymentCount,
          amountEuros,
        })),
      },
      table: {
        title: `Receitas ${from} a ${to}`,
        columns: ["Mês", "Pagamentos", "Total (€)"],
        rows: items.map((i) => ({
          Mês: i.month,
          Pagamentos: i.paymentCount,
          "Total (€)": i.amountEuros,
        })),
      },
    };
  }

  private async listRecentEnrollments(args: Record<string, unknown>): Promise<ToolExecution> {
    const limit = optionalLimit(args.limit);
    const { entities, raw } = await this.enrollments
      .createQueryBuilder("e")
      .leftJoin(Member, "mem", "mem.enrollmentId = e.id")
      .addSelect("mem.id", "convertedMemberId")
      .where("e.erasedAt IS NULL")
      .orderBy("e.createdAt", "DESC")
      .take(limit)
      .getRawAndEntities<{ e_id: string; convertedMemberId: string | null }>();

    const converted = new Map(raw.map((r) => [r.e_id, r.convertedMemberId ?? null]));
    const items = entities.map((e) => ({
      fullName: e.name,
      interest: e.message ? truncate(e.message, 80) : null,
      status: e.status,
      createdAt: e.createdAt.toISOString(),
      isConverted: Boolean(converted.get(e.id)),
    }));

    return {
      forLlm: { count: items.length, items },
      table: {
        title: "Últimas inscrições",
        columns: ["Nome", "Interesse", "Estado", "Criada em", "Convertida"],
        rows: items.map((i) => ({
          Nome: i.fullName,
          Interesse: i.interest,
          Estado: i.status,
          "Criada em": i.createdAt.slice(0, 10),
          Convertida: i.isConverted,
        })),
      },
    };
  }

  private async paidMap(chargeIds: string[]): Promise<Map<string, number>> {
    const map = new Map<string, number>();
    if (!chargeIds.length) return map;
    const raw = await this.payments
      .createQueryBuilder("p")
      .select("p.chargeId", "chargeId")
      .addSelect("COALESCE(SUM(p.amountCents), 0)", "sum")
      .where("p.chargeId IN (:...ids)", { ids: chargeIds })
      .groupBy("p.chargeId")
      .getRawMany<{ chargeId: string; sum: string }>();
    for (const r of raw) map.set(r.chargeId, Number(r.sum));
    return map;
  }
}

function truncate(value: string, max: number): string {
  const t = value.trim();
  return t.length <= max ? t : `${t.slice(0, max - 1)}…`;
}
