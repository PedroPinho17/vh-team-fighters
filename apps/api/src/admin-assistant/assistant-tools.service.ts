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
  buildAssistantTools,
  isAssistantToolName,
  type AssistantModuleFlags,
  type AssistantToolName,
} from "./assistant-tool-defs";
import { assertNoPii, eurosFromCents } from "./pii";
import {
  MEMBER_MATCH_CAP,
  TOOL_ROW_CAP,
  type ToolExecution,
} from "./assistant.types";
import type { LlmToolDefinition } from "../llm/llm.types";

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

  async moduleFlags(): Promise<AssistantModuleFlags> {
    const [payments, membership, enrollments] = await Promise.all([
      this.modules.isEnabled("payments"),
      this.modules.isEnabled("membership"),
      this.modules.isEnabled("enrollments"),
    ]);
    return { payments, membership, enrollments };
  }

  async enabledPlanKinds(): Promise<PlanKind[]> {
    const flags = await this.moduleFlags();
    return enabledKinds({ payments: flags.payments, membership: flags.membership });
  }

  async listToolDefinitions(): Promise<LlmToolDefinition[]> {
    return buildAssistantTools(await this.moduleFlags());
  }

  async execute(name: string, args: Record<string, unknown>): Promise<ToolExecution> {
    if (!isAssistantToolName(name)) {
      throw new BadRequestException(`Ferramenta desconhecida: ${name}`);
    }
    const flags = await this.moduleFlags();
    const enabled = enabledKinds({ payments: flags.payments, membership: flags.membership });
    const result = await this.dispatch(name, args, enabled, flags);
    assertNoPii(result.forLlm, name);
    if (result.table) assertNoPii(result.table, `${name}.table`);
    return result;
  }

  private async dispatch(
    name: AssistantToolName,
    args: Record<string, unknown>,
    enabled: PlanKind[],
    flags: AssistantModuleFlags,
  ): Promise<ToolExecution> {
    switch (name) {
      case "getPaymentSummary":
        return this.getPaymentSummary(args, enabled);
      case "listUnpaidMembers":
        return this.listUnpaidMembers(args, enabled, false);
      case "listOverdueMembers":
        return this.listUnpaidMembers(args, enabled, true);
      case "getMemberStatus":
        return this.getMemberStatus(args, enabled, flags);
      case "countActiveMembers":
        return this.countActiveMembers(args, enabled, flags);
      case "getRevenueByMonth":
        return this.getRevenueByMonth(args, enabled);
      case "listRecentEnrollments":
        return this.listRecentEnrollments(args, flags);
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
      .leftJoin("c.member", "m")
      .leftJoin("c.plan", "p")
      .select("c.id", "id")
      .addSelect("c.kind", "kind")
      .addSelect("c.period", "period")
      .addSelect("c.amountCents", "amountCents")
      .addSelect("c.dueDate", "dueDate")
      .addSelect("c.status", "status")
      .addSelect("m.fullName", "fullName")
      .addSelect("m.memberNumber", "memberNumber")
      .addSelect("p.name", "planName")
      .where("c.kind IN (:...kinds)", { kinds })
      .andWhere("c.status IN (:...statuses)", { statuses: UNPAID });
    if (period) qb.andWhere("c.period = :period", { period });
    if (overdueOnly) qb.andWhere("c.dueDate < :today", { today });
    qb.orderBy("c.dueDate", "ASC").addOrderBy("m.fullName", "ASC").take(TOOL_ROW_CAP);

    const rawRows = await qb.getRawMany<{
      id: string;
      kind: PlanKind;
      period: string;
      amountCents: string;
      dueDate: string;
      status: ChargeStatus;
      fullName: string | null;
      memberNumber: string | null;
      planName: string | null;
    }>();
    const paidMap = await this.paidMap(rawRows.map((c) => c.id));

    const rows = rawRows.map((c) => {
      const amountCents = Number(c.amountCents);
      const paid = paidMap.get(c.id) ?? 0;
      const remaining = remainingCents(amountCents, paid);
      const overdue = isChargeOverdue(c.status, c.dueDate, today);
      return {
        name: c.fullName ?? "—",
        memberNumber: c.memberNumber,
        kind: c.kind,
        planName: c.planName ?? "—",
        period: c.period,
        amountEuros: eurosFromCents(amountCents),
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
    flags: AssistantModuleFlags,
  ): Promise<ToolExecution> {
    const name = requireName(args.name);
    if (!enabled.length) {
      return {
        forLlm: {
          matches: [],
          note: "Módulos de faturação desactivados.",
          enabledModules: { payments: flags.payments, membership: flags.membership },
        },
        table: { title: "Membros", columns: ["Nome"], rows: [] },
      };
    }

    const qb = this.members
      .createQueryBuilder("m")
      .select("m.id", "id")
      .addSelect("m.fullName", "fullName")
      .addSelect("m.status", "status")
      .addSelect("m.isAthlete", "isAthlete")
      .addSelect("m.isMember", "isMember")
      .addSelect("m.memberNumber", "memberNumber")
      .addSelect("m.trainingPlanId", "trainingPlanId")
      .addSelect("m.membershipPlanId", "membershipPlanId")
      .where("m.fullName ILIKE :q ESCAPE '\\'", { q: `%${escapeLike(name)}%` })
      .andWhere(
        enabled.includes(PlanKind.TRAINING) && enabled.includes(PlanKind.MEMBERSHIP)
          ? "(m.isAthlete = true OR m.isMember = true)"
          : enabled.includes(PlanKind.TRAINING)
            ? "m.isAthlete = true"
            : "m.isMember = true",
      )
      .orderBy("m.fullName", "ASC")
      .take(MEMBER_MATCH_CAP);

    const members = await qb.getRawMany<{
      id: string;
      fullName: string;
      status: MemberStatus;
      isAthlete: boolean;
      isMember: boolean;
      memberNumber: string | null;
      trainingPlanId: string | null;
      membershipPlanId: string | null;
    }>();

    const planIds = [
      ...new Set(
        members
          .flatMap((m) => [
            flags.payments ? m.trainingPlanId : null,
            flags.membership ? m.membershipPlanId : null,
          ])
          .filter((v): v is string => !!v),
      ),
    ];
    const planMap = new Map(
      (
        planIds.length
          ? await this.plans.find({ where: { id: In(planIds) }, select: ["id", "name"] })
          : []
      ).map((p) => [p.id, p.name]),
    );

    const matches = [];
    for (const m of members) {
      const recentRaw = await this.charges
        .createQueryBuilder("c")
        .select("c.id", "id")
        .addSelect("c.kind", "kind")
        .addSelect("c.period", "period")
        .addSelect("c.status", "status")
        .addSelect("c.amountCents", "amountCents")
        .addSelect("c.dueDate", "dueDate")
        .where("c.memberId = :id", { id: m.id })
        .andWhere("c.kind IN (:...kinds)", { kinds: enabled })
        .orderBy("c.dueDate", "DESC")
        .take(5)
        .getRawMany<{
          id: string;
          kind: PlanKind;
          period: string;
          status: ChargeStatus;
          amountCents: string;
          dueDate: string;
        }>();
      const paidMap = await this.paidMap(recentRaw.map((c) => c.id));
      const today = todayUtcDateString();

      const entry: Record<string, unknown> = {
        name: m.fullName,
        status: m.status,
        recentCharges: recentRaw.map((c) => {
          const amountCents = Number(c.amountCents);
          return {
            kind: c.kind,
            period: c.period,
            status: c.status,
            amountEuros: eurosFromCents(amountCents),
            remainingEuros: eurosFromCents(remainingCents(amountCents, paidMap.get(c.id) ?? 0)),
            dueDate: c.dueDate,
            isOverdue: isChargeOverdue(c.status, c.dueDate, today),
          };
        }),
      };
      if (flags.payments) {
        entry.isAthlete = m.isAthlete;
        entry.trainingPlan = m.trainingPlanId ? planMap.get(m.trainingPlanId) ?? null : null;
      }
      if (flags.membership) {
        entry.isMember = m.isMember;
        entry.memberNumber = m.memberNumber;
        entry.membershipPlan = m.membershipPlanId
          ? planMap.get(m.membershipPlanId) ?? null
          : null;
      }
      matches.push(entry);
    }

    const columns = ["Nome", "Estado"];
    if (flags.payments) columns.push("Atleta", "Plano treino");
    if (flags.membership) columns.push("N.º Sócio", "Sócio", "Plano quota");

    return {
      forLlm: {
        query: name,
        matches,
        enabledModules: { payments: flags.payments, membership: flags.membership },
      },
      table: {
        title: `Membros encontrados (${matches.length})`,
        columns,
        rows: matches.map((m) => {
          const row: Record<string, string | number | boolean | null> = {
            Nome: m.name as string,
            Estado: m.status as string,
          };
          if (flags.payments) {
            row.Atleta = Boolean(m.isAthlete);
            row["Plano treino"] = (m.trainingPlan as string | null) ?? null;
          }
          if (flags.membership) {
            row["N.º Sócio"] = (m.memberNumber as string | null) ?? null;
            row.Sócio = Boolean(m.isMember);
            row["Plano quota"] = (m.membershipPlan as string | null) ?? null;
          }
          return row;
        }),
      },
    };
  }

  private async countActiveMembers(
    args: Record<string, unknown>,
    enabled: PlanKind[],
    flags: AssistantModuleFlags,
  ): Promise<ToolExecution> {
    // Fail closed if a disabled kind is explicitly requested.
    const kind = optionalKind(args.kind, enabled);

    const summary: Record<string, unknown> = {
      filteredKind: kind ?? null,
      enabledModules: { payments: flags.payments, membership: flags.membership },
    };
    const tableRows: Array<Record<string, string | number | boolean | null>> = [];

    if (flags.payments && (!kind || kind === PlanKind.TRAINING)) {
      const athletes = await this.members.count({
        where: { status: MemberStatus.ACTIVE, isAthlete: true },
      });
      summary.activeAthletes = athletes;
      tableRows.push({ Grupo: "Atletas ativos", Total: athletes });
    }
    if (flags.membership && (!kind || kind === PlanKind.MEMBERSHIP)) {
      const socios = await this.members.count({
        where: { status: MemberStatus.ACTIVE, isMember: true },
      });
      summary.activeMembers = socios;
      tableRows.push({ Grupo: "Sócios ativos", Total: socios });
    }
    if (flags.payments && flags.membership && !kind) {
      const both = await this.members.count({
        where: { status: MemberStatus.ACTIVE, isAthlete: true, isMember: true },
      });
      summary.both = both;
      tableRows.push({ Grupo: "Atleta e sócio", Total: both });
    }

    const disabled: string[] = [];
    if (!flags.payments) disabled.push("payments");
    if (!flags.membership) disabled.push("membership");
    if (disabled.length) {
      summary.note = `Módulo(s) desactivado(s): ${disabled.join(", ")}. Campos desses perfis foram omitidos.`;
    }

    return {
      forLlm: summary,
      table: {
        title: "Contagem de membros ativos",
        columns: ["Grupo", "Total"],
        rows: tableRows,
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

    // paidAt is timestamp without time zone stored as UTC — do not AT TIME ZONE again.
    const raw = await this.payments
      .createQueryBuilder("p")
      .innerJoin("p.charge", "c")
      .select(`to_char(p."paidAt", 'YYYY-MM')`, "month")
      .addSelect("COALESCE(SUM(p.amountCents), 0)", "amountCents")
      .addSelect("COUNT(*)", "paymentCount")
      .where("c.kind IN (:...kinds)", { kinds })
      .andWhere(`to_char(p."paidAt", 'YYYY-MM') BETWEEN :from AND :to`, { from, to })
      .groupBy("month")
      .orderBy("month", "ASC")
      .getRawMany<{ month: string; amountCents: string; paymentCount: string }>();

    const items = raw.map((r) => ({
      month: r.month,
      paymentCount: Number(r.paymentCount),
      amountEuros: eurosFromCents(Number(r.amountCents)),
    }));

    return {
      forLlm: { from, to, kind: kind ?? null, items },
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

  private async listRecentEnrollments(
    args: Record<string, unknown>,
    flags: AssistantModuleFlags,
  ): Promise<ToolExecution> {
    if (!flags.enrollments) {
      throw new BadRequestException("O módulo «enrollments» está desactivado.");
    }

    const limit = optionalLimit(args.limit);
    const raw = await this.enrollments
      .createQueryBuilder("e")
      .leftJoin(Member, "mem", "mem.enrollmentId = e.id")
      .select("e.id", "id")
      .addSelect("e.name", "fullName")
      .addSelect("e.status", "status")
      .addSelect("e.createdAt", "createdAt")
      .addSelect("mem.id", "convertedMemberId")
      .where("e.erasedAt IS NULL")
      .orderBy("e.createdAt", "DESC")
      .take(limit)
      .getRawMany<{
        id: string;
        fullName: string;
        status: string;
        createdAt: Date | string;
        convertedMemberId: string | null;
      }>();

    const items = raw.map((e) => {
      const createdAt =
        e.createdAt instanceof Date ? e.createdAt.toISOString() : String(e.createdAt);
      return {
        fullName: e.fullName,
        status: e.status,
        createdAt,
        isConverted: Boolean(e.convertedMemberId),
      };
    });

    return {
      forLlm: { count: items.length, items },
      table: {
        title: "Últimas inscrições",
        columns: ["Nome", "Estado", "Criada em", "Convertida"],
        rows: items.map((i) => ({
          Nome: i.fullName,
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
