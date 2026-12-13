import { BadRequestException, ForbiddenException, Inject, Injectable } from "@nestjs/common";
import { InjectRepository } from "@nestjs/typeorm";
import { In, IsNull, Repository } from "typeorm";
import {
  Charge,
  ChargeKind,
  ChargeStatus,
  EmailTemplate,
  Enrollment,
  Event,
  FaqItem,
  GalleryItem,
  Member,
  MemberModality,
  MemberStatus,
  Modality,
  Notification,
  NotificationAudience,
  NotificationChannel,
  Payment,
  Plan,
  PlanKind,
  Post,
  REGISTRATION_PERIOD,
  Sponsor,
  TrainingSlot,
} from "@vh/database";
import { EMAIL_TEMPLATE_DEFINITIONS, EMAIL_TEMPLATE_GROUPS, notificationTemplate } from "@vh/shared";
import {
  isChargeOverdue,
  remainingCents,
  todayLisbonDateString,
} from "../billing/billing.utils";
import { BillingAutomationService } from "../billing/billing-automation.service";
import { enabledKinds } from "../billing/module-access";
import { escapeLike } from "../billing/pagination";
import { ModulesService } from "../modules/modules.service";
import {
  REGISTRATION_FILTER_STATUS,
  REGISTRATION_STATUS_LABEL,
  deriveRegistrationStatus,
  parseRegistrationFilter,
} from "../registrations/registration-status";
import { RegistrationsService } from "../registrations/registrations.service";
import {
  chargeKindLabel,
  chargeKindsFor,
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
  isToolAllowedForRole,
  isToolEnabledByModules,
  type AssistantModuleFlags,
  type AssistantToolName,
} from "./assistant-tool-defs";
import { assertNoPii, eurosFromCents } from "./pii";
import {
  ATHLETE_PAYMENT_CAP,
  EDITOR_FINANCIAL_DENIAL,
  MEMBER_MATCH_CAP,
  TOOL_ROW_CAP,
  type ToolExecution,
} from "./assistant.types";
import {
  derivePeriodPaymentStatus,
  matchesPaymentFilter,
  parseMemberPeriod,
  parsePaymentListFilter,
} from "../members/period-payment";
import type { LlmToolDefinition } from "../llm/llm.types";
import { lisbonTs } from "../common/lisbon-sql";

export const SPONSORS_MODULE_OFF = "O módulo de patrocinadores está desativado.";

const NOTIFICATION_CHANNEL_LABEL: Record<NotificationChannel, string> = {
  [NotificationChannel.EMAIL]: "Email",
  [NotificationChannel.WHATSAPP]: "WhatsApp",
  [NotificationChannel.EMAIL_AND_WHATSAPP]: "Email e WhatsApp",
  [NotificationChannel.WHATSAPP_GROUP]: "Grupo do WhatsApp",
};

const NOTIFICATION_AUDIENCE_LABEL: Record<NotificationAudience, string> = {
  [NotificationAudience.MEMBERS]: "Atletas escolhidos",
  [NotificationAudience.UNPAID]: "Pagamento em falta",
  [NotificationAudience.OVERDUE]: "Em atraso",
  [NotificationAudience.ACTIVE_ATHLETES]: "Todos os atletas ativos",
  [NotificationAudience.MODALITIES]: "Por modalidade",
  [NotificationAudience.WHATSAPP_GROUP]: "Grupo do clube",
};

const UNPAID: ChargeStatus[] = [ChargeStatus.PENDING, ChargeStatus.PARTIAL];

@Injectable()
export class AssistantToolsService {
  constructor(
    @InjectRepository(Charge) private readonly charges: Repository<Charge>,
    @InjectRepository(Member) private readonly members: Repository<Member>,
    @InjectRepository(Payment) private readonly payments: Repository<Payment>,
    @InjectRepository(Plan) private readonly plans: Repository<Plan>,
    @InjectRepository(Enrollment) private readonly enrollments: Repository<Enrollment>,
    @InjectRepository(Modality) private readonly modalities: Repository<Modality>,
    @InjectRepository(MemberModality) private readonly memberModalities: Repository<MemberModality>,
    @InjectRepository(Event) private readonly events: Repository<Event>,
    @InjectRepository(Post) private readonly posts: Repository<Post>,
    @InjectRepository(GalleryItem) private readonly gallery: Repository<GalleryItem>,
    @InjectRepository(FaqItem) private readonly faq: Repository<FaqItem>,
    @InjectRepository(TrainingSlot) private readonly slots: Repository<TrainingSlot>,
    @InjectRepository(Sponsor) private readonly sponsors: Repository<Sponsor>,
    @Inject(ModulesService) private readonly modules: ModulesService,
    @Inject(RegistrationsService) private readonly registrations: RegistrationsService,
    @Inject(BillingAutomationService) private readonly automation: BillingAutomationService,
    @InjectRepository(Notification) private readonly notifications?: Repository<Notification>,
    @InjectRepository(EmailTemplate) private readonly emailTemplates?: Repository<EmailTemplate>,
  ) {}

  async moduleFlags(): Promise<AssistantModuleFlags> {
    const [payments, membership, enrollments, sponsors] = await Promise.all([
      this.modules.isEnabled("payments"),
      this.modules.isEnabled("membership"),
      this.modules.isEnabled("enrollments"),
      this.modules.isEnabled("sponsors"),
    ]);
    return { payments, membership, enrollments, sponsors };
  }

  async enabledPlanKinds(): Promise<PlanKind[]> {
    const flags = await this.moduleFlags();
    return enabledKinds({ payments: flags.payments, membership: flags.membership });
  }

  async listToolDefinitions(role = "ADMIN"): Promise<LlmToolDefinition[]> {
    return buildAssistantTools(await this.moduleFlags(), role);
  }

  async execute(
    name: string,
    args: Record<string, unknown>,
    role = "ADMIN",
  ): Promise<ToolExecution> {
    if (!isAssistantToolName(name)) {
      throw new BadRequestException(`Ferramenta desconhecida: ${name}`);
    }
    if (!isToolAllowedForRole(role, name)) {
      throw new ForbiddenException(EDITOR_FINANCIAL_DENIAL);
    }
    const flags = await this.moduleFlags();
    // Same rule as the tool list: a tool whose module is off is never executed,
    // even if the model names it anyway.
    if (!isToolEnabledByModules(name, flags)) {
      throw new ForbiddenException(SPONSORS_MODULE_OFF);
    }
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
      case "listModalitiesWithAthleteCounts":
        return this.listModalitiesWithAthleteCounts();
      case "listAthletesByPaymentStatus":
        return this.listAthletesByPaymentStatus(args, enabled);
      case "getClubContentOverview":
        return this.getClubContentOverview();
      case "listSponsorsSummary":
        return this.listSponsorsSummary();
      case "listPublicSponsors":
        return this.listPublicSponsors();
      case "listTrainingSchedule":
        return this.listTrainingSchedule();
      case "listModalityPrices":
        return this.listModalityPrices(flags);
      case "getRegistrationSummary":
        return this.getRegistrationSummary(flags);
      case "listAthletesByRegistrationStatus":
        return this.listAthletesByRegistrationStatus(args, flags);
      case "listRecentNotifications":
        return this.listRecentNotifications(args, enabled);
      case "listEmailTemplates":
        return this.listEmailTemplates();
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
    const today = todayLisbonDateString();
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
      .where("c.kind IN (:...kinds)", { kinds: chargeKindsFor(kinds) })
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
    const today = todayLisbonDateString();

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
      .addSelect("m.id", "memberId")
      .addSelect("m.fullName", "fullName")
      .addSelect("m.memberNumber", "memberNumber")
      .addSelect("p.name", "planName")
      .where("c.kind IN (:...kinds)", { kinds: chargeKindsFor(kinds) })
      .andWhere("c.status IN (:...statuses)", { statuses: UNPAID });
    if (period) qb.andWhere("c.period = :period", { period });
    if (overdueOnly) qb.andWhere("c.dueDate < :today", { today });
    qb.orderBy("c.dueDate", "ASC").addOrderBy("m.fullName", "ASC").take(TOOL_ROW_CAP);

    const rawRows = await qb.getRawMany<{
      id: string;
      kind: ChargeKind;
      period: string;
      amountCents: string;
      dueDate: string;
      status: ChargeStatus;
      memberId: string | null;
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
        memberId: c.memberId,
        name: c.fullName ?? "—",
        memberNumber: c.memberNumber,
        kind: c.kind,
        // Athletes have no plan any more (fee from modalities): only quotas name one.
        planName: c.kind === ChargeKind.MEMBERSHIP ? c.planName ?? "—" : null,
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
          "Plano de quota",
          "Período",
          "Valor (€)",
          "Em falta (€)",
          "Vencimento",
          "Em atraso",
        ],
        rows: rows.map((r) => ({
          Nome: r.name,
          "N.º Sócio": r.memberNumber,
          Tipo: chargeKindLabel(r.kind),
          "Plano de quota": r.planName,
          Período: r.period,
          "Valor (€)": r.amountEuros,
          "Em falta (€)": r.remainingEuros,
          Vencimento: r.dueDate,
          "Em atraso": r.isOverdue,
          _registo: r.memberId,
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
          note: "Módulos de faturação desativados.",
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
      membershipPlanId: string | null;
    }>();

    const planIds = [
      ...new Set(
        members
          .map((m) => (flags.membership ? m.membershipPlanId : null))
          .filter((v): v is string => !!v),
      ),
    ];
    const memberIds = members.map((m) => m.id);
    const [modalityRows, registrationRows] =
      flags.payments && memberIds.length
        ? await Promise.all([
            this.memberModalities.find({
              where: { memberId: In(memberIds), endedAt: IsNull() },
              relations: { modality: true },
            }),
            this.charges.find({
              where: { memberId: In(memberIds), kind: ChargeKind.REGISTRATION, period: REGISTRATION_PERIOD },
              select: ["id", "memberId", "status", "waiverReason"],
            }),
          ])
        : [[], []];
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
        .andWhere("c.kind IN (:...kinds)", { kinds: chargeKindsFor(enabled) })
        .orderBy("c.dueDate", "DESC")
        .take(5)
        .getRawMany<{
          id: string;
          kind: ChargeKind;
          period: string;
          status: ChargeStatus;
          amountCents: string;
          dueDate: string;
        }>();
      const paidMap = await this.paidMap(recentRaw.map((c) => c.id));
      const today = todayLisbonDateString();

      const entry: Record<string, unknown> = {
        name: m.fullName,
        status: m.status,
        recentCharges: recentRaw.map((c) => {
          const amountCents = Number(c.amountCents);
          return {
            kind: chargeKindLabel(c.kind),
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
        if (m.isAthlete) {
          entry.modalities = modalityRows
            .filter((mm) => mm.memberId === m.id && mm.modality)
            .map((mm) => mm.modality?.name ?? "");
          entry.registration =
            REGISTRATION_STATUS_LABEL[
              deriveRegistrationStatus(registrationRows.find((r) => r.memberId === m.id) ?? null)
            ];
        }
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
    if (flags.payments) columns.push("Atleta", "Modalidades", "Inscrição");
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
        rows: matches.map((m, index) => {
          const row: Record<string, string | number | boolean | null> = {
            Nome: m.name as string,
            Estado: m.status as string,
            _registo: members[index]?.id ?? null,
          };
          if (flags.payments) {
            row.Atleta = Boolean(m.isAthlete);
            row.Modalidades = ((m.modalities as string[] | undefined) ?? []).join(", ") || null;
            row["Inscrição"] = (m.registration as string | undefined) ?? null;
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
      summary.note = `Módulo(s) desativado(s): ${disabled.join(", ")}. Campos desses perfis foram omitidos.`;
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

    // paidAt is stored as UTC without time zone: months are counted in Lisbon time.
    const paidMonth = `to_char(${lisbonTs('p."paidAt"')}, 'YYYY-MM')`;
    const raw = await this.payments
      .createQueryBuilder("p")
      .innerJoin("p.charge", "c")
      .select(paidMonth, "month")
      .addSelect("COALESCE(SUM(p.amountCents), 0)", "amountCents")
      .addSelect("COUNT(*)", "paymentCount")
      .where("c.kind IN (:...kinds)", { kinds: chargeKindsFor(kinds) })
      .andWhere(`${paidMonth} BETWEEN :from AND :to`, { from, to })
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
      throw new BadRequestException("O módulo «enrollments» está desativado.");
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

  /** Read-only: what was sent, when and to how many. No names, contacts or message text. */
  private async listRecentNotifications(
    args: Record<string, unknown>,
    enabled: PlanKind[],
  ): Promise<ToolExecution> {
    if (!enabled.length) {
      throw new BadRequestException("Módulos de faturação desativados.");
    }
    const raw = Number(args.limit ?? 10);
    const take = Number.isInteger(raw) ? Math.min(Math.max(raw, 1), 20) : 10;
    const rows = this.notifications
      ? await this.notifications.find({ order: { createdAt: "DESC" }, take })
      : [];
    const items = rows.map((n) => ({
      date: n.createdAt.toISOString().slice(0, 16).replace("T", " "),
      channel: NOTIFICATION_CHANNEL_LABEL[n.channel] ?? n.channel,
      audience: NOTIFICATION_AUDIENCE_LABEL[n.audienceType] ?? n.audienceType,
      period: typeof n.audienceParams?.period === "string" ? n.audienceParams.period : null,
      template: notificationTemplate(n.templateKey)?.label ?? n.templateKey,
      emails: n.emailCount,
      whatsapp: n.whatsappCount,
      skipped: n.skippedCount,
    }));
    return {
      forLlm: { count: items.length, items, note: "Só leitura: o assistente não envia notificações." },
      table: {
        title: "Notificações recentes",
        columns: ["Data", "Canal", "Público", "Modelo", "Emails", "WhatsApp", "Sem contacto"],
        rows: items.map((i) => ({
          Data: i.date,
          Canal: i.channel,
          Público: i.period ? `${i.audience} (${i.period})` : i.audience,
          Modelo: i.template,
          Emails: i.emails,
          WhatsApp: i.whatsapp,
          "Sem contacto": i.skipped,
        })),
      },
    };
  }

  /** Read-only: which emails exist and whether they were edited. Never edits or sends. */
  private async listEmailTemplates(): Promise<ToolExecution> {
    const rows = this.emailTemplates ? await this.emailTemplates.find() : [];
    const byKey = new Map(rows.map((r) => [r.key as string, r]));
    const groupLabel = new Map(EMAIL_TEMPLATE_GROUPS.map((g) => [g.key, g.label]));
    const items = EMAIL_TEMPLATE_DEFINITIONS.map((def) => {
      const row = byKey.get(def.key);
      return {
        group: groupLabel.get(def.group) ?? def.group,
        template: def.label,
        when: def.description,
        state: row ? "Personalizado" : "Original",
        enabled: row && def.optional ? row.enabled : true,
        updated: row ? row.updatedAt.toISOString().slice(0, 10) : null,
      };
    });
    return {
      forLlm: {
        count: items.length,
        items,
        note: "Só leitura: o assistente não edita nem envia emails. Para editar, abre Emails no menu.",
      },
      table: {
        title: "Emails",
        columns: ["Grupo", "Modelo", "Estado", "Ativo", "Última edição"],
        rows: items.map((i) => ({
          Grupo: i.group,
          Modelo: i.template,
          Estado: i.state,
          Ativo: i.enabled ? "Sim" : "Não",
          "Última edição": i.updated ?? "—",
        })),
      },
    };
  }

  private async listModalitiesWithAthleteCounts(): Promise<ToolExecution> {
    const raw = await this.modalities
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
      .addSelect("COUNT(mem.id)", "athleteCount")
      .groupBy("mod.id")
      .addGroupBy("mod.name")
      .addGroupBy("mod.order")
      .orderBy("mod.order", "ASC")
      .addOrderBy("mod.name", "ASC")
      .getRawMany<{ name: string; athleteCount: string }>();

    const items = raw.map((row) => ({
      name: row.name,
      activeAthletes: Number(row.athleteCount ?? 0),
    }));
    return {
      forLlm: { count: items.length, items },
      table: {
        title: "Modalidades",
        columns: ["Modalidade", "Atletas ativos"],
        rows: items.map((item) => ({
          Modalidade: item.name,
          "Atletas ativos": item.activeAthletes,
        })),
      },
    };
  }

  private async listAthletesByPaymentStatus(
    args: Record<string, unknown>,
    enabled: PlanKind[],
  ): Promise<ToolExecution> {
    if (!enabled.length) {
      throw new BadRequestException("Módulos de faturação desativados.");
    }
    const period = args.period == null || args.period === ""
      ? parseMemberPeriod(undefined)
      : parseMemberPeriod(String(args.period));
    const filter = parsePaymentListFilter(
      args.paymentStatus == null ? "all" : String(args.paymentStatus),
    );
    const raw = await this.charges
      .createQueryBuilder("c")
      .innerJoin("c.member", "m")
      .select("m.id", "memberId")
      .addSelect("m.fullName", "fullName")
      .addSelect("m.memberNumber", "memberNumber")
      .addSelect("COUNT(*)", "total")
      .addSelect(`SUM(CASE WHEN c.status = 'PAID' THEN 1 ELSE 0 END)`, "paid")
      .addSelect(`SUM(CASE WHEN c.status = 'PENDING' THEN 1 ELSE 0 END)`, "pending")
      .addSelect(`SUM(CASE WHEN c.status = 'PARTIAL' THEN 1 ELSE 0 END)`, "partial")
      .addSelect(`SUM(CASE WHEN c.status = 'WAIVED' THEN 1 ELSE 0 END)`, "waived")
      .addSelect(
        `SUM(CASE WHEN c.status IN ('PENDING','PARTIAL') AND c.dueDate < :today THEN 1 ELSE 0 END)`,
        "overdue",
      )
      .addSelect(
        `COALESCE(SUM(CASE WHEN c.status <> 'WAIVED' THEN c.amountCents ELSE 0 END), 0)`,
        "amountCents",
      )
      .where("c.period = :period", { period })
      .andWhere("c.kind IN (:...kinds)", { kinds: chargeKindsFor(enabled) })
      .groupBy("m.id")
      .addGroupBy("m.fullName")
      .addGroupBy("m.memberNumber")
      .orderBy("m.fullName", "ASC")
      .setParameter("today", todayLisbonDateString())
      .getRawMany<{
        memberId: string;
        fullName: string;
        memberNumber: string | null;
        total: string;
        paid: string;
        pending: string;
        partial: string;
        waived: string;
        overdue: string;
        amountCents: string;
      }>();

    const items = raw
      .map((row) => {
        const status = derivePeriodPaymentStatus({
          total: Number(row.total ?? 0),
          paid: Number(row.paid ?? 0),
          pending: Number(row.pending ?? 0),
          partial: Number(row.partial ?? 0),
          waived: Number(row.waived ?? 0),
          overdue: Number(row.overdue ?? 0),
        });
        return {
          id: row.memberId,
          name: row.fullName,
          memberNumber: row.memberNumber,
          status,
          amountEuros: eurosFromCents(Number(row.amountCents ?? 0)),
        };
      })
      .filter((row) => matchesPaymentFilter(row.status, filter))
      .slice(0, ATHLETE_PAYMENT_CAP);

    return {
      forLlm: {
        period,
        paymentStatus: filter,
        count: items.length,
        cappedAt: ATHLETE_PAYMENT_CAP,
        items: items.map(({ id: _id, ...rest }) => rest),
      },
      table: {
        title: `Pagamentos ${period}`,
        columns: ["Nome", "N.º Sócio", "Estado", "Valor (€)"],
        rows: items.map((item) => ({
          Nome: item.name,
          "N.º Sócio": item.memberNumber,
          Estado: item.status,
          "Valor (€)": item.amountEuros,
          _registo: item.id,
        })),
      },
    };
  }

  private async getClubContentOverview(): Promise<ToolExecution> {
    const [events, posts, gallery, faq, slots] = await Promise.all([
      this.events.find({ order: { date: "DESC" }, take: 5 }),
      this.posts.find({ order: { publishedAt: "DESC", createdAt: "DESC" }, take: 5 }),
      this.gallery.find({ relations: { album: true }, order: { sortOrder: "ASC" }, take: 5 }),
      this.faq.find({ order: { order: "ASC" }, take: 5 }),
      this.slots.count(),
    ]);
    const [eventCount, postCount, galleryCount, faqCount] = await Promise.all([
      this.events.count(),
      this.posts.count(),
      this.gallery.count(),
      this.faq.count(),
    ]);
    const overview = {
      events: { count: eventCount, recentTitles: events.map((e) => e.title) },
      posts: { count: postCount, recentTitles: posts.map((p) => p.title) },
      gallery: {
        count: galleryCount,
        recentTitles: gallery.map((g) => g.alt || g.album?.name || "Imagem"),
      },
      faq: { count: faqCount, recentTitles: faq.map((f) => f.question) },
      trainingSlots: { count: slots },
    };
    return {
      forLlm: overview,
      table: {
        title: "Conteúdos do clube",
        columns: ["Área", "Total", "Recentes"],
        rows: [
          { Área: "Eventos", Total: eventCount, Recentes: overview.events.recentTitles.join("; ") },
          { Área: "Notícias", Total: postCount, Recentes: overview.posts.recentTitles.join("; ") },
          { Área: "Galeria", Total: galleryCount, Recentes: overview.gallery.recentTitles.join("; ") },
          { Área: "FAQ", Total: faqCount, Recentes: overview.faq.recentTitles.join("; ") },
          { Área: "Horários", Total: slots, Recentes: null },
        ],
      },
    };
  }

  private async listSponsorsSummary(): Promise<ToolExecution> {
    const rows = await this.sponsors.find({ order: { order: "ASC", name: "ASC" }, take: TOOL_ROW_CAP });
    const items = rows.map((s) => ({
      name: s.name,
      tier: s.tier,
      active: s.active,
      amountCents: s.amountCents,
      startsAt: s.startsAt ? s.startsAt.toISOString().slice(0, 10) : null,
      endsAt: s.endsAt ? s.endsAt.toISOString().slice(0, 10) : null,
    }));
    return {
      forLlm: { count: items.length, items },
      table: {
        title: "Patrocinadores",
        columns: ["Nome", "Escalão", "Ativo", "Valor (€)", "Início", "Fim"],
        rows: items.map((s) => ({
          Nome: s.name,
          Escalão: s.tier,
          Ativo: s.active,
          "Valor (€)": s.amountCents == null ? null : eurosFromCents(s.amountCents),
          Início: s.startsAt,
          Fim: s.endsAt,
        })),
      },
    };
  }

  private async listPublicSponsors(): Promise<ToolExecution> {
    const rows = await this.sponsors.find({
      select: ["id", "name", "tier", "active", "websiteUrl"],
      order: { order: "ASC", name: "ASC" },
      take: TOOL_ROW_CAP,
    });
    const items = rows.map((s) => ({
      name: s.name,
      tier: s.tier,
      active: s.active,
      websiteUrl: s.websiteUrl,
    }));
    return {
      forLlm: { count: items.length, items },
      table: {
        title: "Patrocinadores",
        columns: ["Nome", "Escalão", "Ativo", "Website"],
        rows: items.map((s) => ({
          Nome: s.name,
          Escalão: s.tier,
          Ativo: s.active,
          Website: s.websiteUrl,
        })),
      },
    };
  }

  private async listTrainingSchedule(): Promise<ToolExecution> {
    const slots = await this.slots.find({
      order: { day: "ASC", startTime: "ASC" },
      take: TOOL_ROW_CAP,
    });
    const items = slots.map((s) => ({
      day: s.day,
      startTime: s.startTime,
      endTime: s.endTime,
      modality: s.modality,
      level: s.level,
      published: s.published,
    }));
    return {
      forLlm: { count: items.length, items },
      table: {
        title: "Horários",
        columns: ["Dia", "Início", "Fim", "Modalidade", "Nível"],
        rows: items.map((s) => ({
          Dia: s.day,
          Início: s.startTime,
          Fim: s.endTime,
          Modalidade: s.modality,
          Nível: s.level,
        })),
      },
    };
  }

  /** Modalities with their price group: monthly fee, add-on fee and the registration fee. */
  private async listModalityPrices(flags: AssistantModuleFlags): Promise<ToolExecution> {
    const [rows, settings] = await Promise.all([
      this.modalities.find({ relations: { priceGroup: true }, order: { order: "ASC", name: "ASC" } }),
      flags.payments ? this.automation.getSettings() : Promise.resolve(null),
    ]);
    const items = rows.map((m) => ({
      modality: m.name,
      published: m.published,
      priceGroup: m.priceGroup?.name ?? null,
      monthlyEuros: m.priceGroup ? eurosFromCents(m.priceGroup.monthlyPriceCents) : null,
      addOnEuros: m.priceGroup
        ? eurosFromCents(m.priceGroup.addOnPriceCents ?? m.priceGroup.monthlyPriceCents)
        : null,
    }));
    return {
      forLlm: {
        rule:
          "A mensalidade de um atleta soma as modalidades ativas: o grupo de preço mais caro conta a mensalidade completa e cada grupo adicional conta o valor de modalidade adicional. Um valor definido à mão no atleta substitui este cálculo. Alterações às modalidades contam a partir do mês seguinte.",
        registrationFeeEuros: settings ? eurosFromCents(settings.registrationFeeCents) : null,
        items,
      },
      table: {
        title: "Preços por modalidade",
        columns: ["Modalidade", "Grupo de preço", "Mensalidade (€)", "Modalidade adicional (€)"],
        rows: items.map((i) => ({
          Modalidade: i.modality,
          "Grupo de preço": i.priceGroup ?? "Sem grupo de preço",
          "Mensalidade (€)": i.monthlyEuros,
          "Modalidade adicional (€)": i.addOnEuros,
        })),
      },
    };
  }

  /** «Quantos atletas têm a inscrição por pagar?»: counts per registration status. */
  private async getRegistrationSummary(flags: AssistantModuleFlags): Promise<ToolExecution> {
    if (!flags.payments) throw new BadRequestException("O módulo «payments» está desativado.");
    const { summary } = await this.registrations.list({ status: "all", limit: 1 });
    const rows = [
      { Estado: REGISTRATION_STATUS_LABEL.PAID, Atletas: summary.paid, "Em falta (€)": null },
      { Estado: REGISTRATION_STATUS_LABEL.OWED, Atletas: summary.owed, "Em falta (€)": eurosFromCents(summary.owedCents) },
      { Estado: REGISTRATION_STATUS_LABEL.LEGACY, Atletas: summary.legacy, "Em falta (€)": null },
      { Estado: REGISTRATION_STATUS_LABEL.EXEMPT, Atletas: summary.exempt, "Em falta (€)": null },
      { Estado: REGISTRATION_STATUS_LABEL.NONE, Atletas: summary.none, "Em falta (€)": null },
    ];
    return {
      forLlm: {
        totalAthletes: summary.total,
        paid: summary.paid,
        owed: summary.owed,
        owedEuros: eurosFromCents(summary.owedCents),
        legacyBeforeApp: summary.legacy,
        exempt: summary.exempt,
        noRecord: summary.none,
        note: "«Anterior à app» e «Isenta» não são cobradas nem contam como receita.",
      },
      table: { title: "Inscrições dos atletas", columns: ["Estado", "Atletas", "Em falta (€)"], rows },
    };
  }

  /** «Quem é anterior à app?» / «quem tem a inscrição por pagar?»: names only, no contacts. */
  private async listAthletesByRegistrationStatus(
    args: Record<string, unknown>,
    flags: AssistantModuleFlags,
  ): Promise<ToolExecution> {
    if (!flags.payments) throw new BadRequestException("O módulo «payments» está desativado.");
    const raw = args.status == null || args.status === "" ? "owed" : String(args.status);
    const status = parseRegistrationFilter(raw);
    const { items, total } = await this.registrations.list({ status, limit: TOOL_ROW_CAP });
    const rows = items.map((r) => ({
      id: r.memberId,
      name: r.fullName,
      athleteStatus: r.memberStatus,
      modalities: r.modalities.map((m) => m.name),
      registration: REGISTRATION_STATUS_LABEL[r.registrationStatus],
      owedEuros: eurosFromCents(r.owedCents),
    }));
    return {
      forLlm: {
        status,
        total,
        cappedAt: TOOL_ROW_CAP,
        items: rows.map(({ id: _id, ...rest }) => rest),
      },
      table: {
        title: `Inscrições: ${status === "all" ? "todas" : REGISTRATION_STATUS_LABEL[REGISTRATION_FILTER_STATUS[status]].toLowerCase()} (${total})`,
        columns: ["Nome", "Estado do atleta", "Modalidades", "Inscrição", "Em falta (€)"],
        rows: rows.map((r) => ({
          Nome: r.name,
          "Estado do atleta": r.athleteStatus,
          Modalidades: r.modalities.join(", ") || null,
          Inscrição: r.registration,
          "Em falta (€)": r.owedEuros,
          _registo: r.id,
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
