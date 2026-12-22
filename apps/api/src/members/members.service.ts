import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Inject,
  Injectable,
  Logger,
  NotFoundException,
  Optional,
} from "@nestjs/common";
import { InjectDataSource, InjectRepository } from "@nestjs/typeorm";
import { DataSource, EntityManager, In, Repository } from "typeorm";
import {
  AuditLog,
  Charge,
  ChargeKind,
  ChargeStatus,
  Enrollment,
  EnrollmentStatus,
  Member,
  MemberModality,
  MemberStatus,
  Modality,
  Notification,
  NotificationRecipient,
  Payment,
  Person,
  Plan,
  PlanKind,
  REGISTRATION_PERIOD,
  ReminderLog,
} from "@vh/database";
import { type AuditInput, AuditService } from "../billing/audit.service";
import { MediaService } from "../media/media.service";
import {
  applyProrationRatio,
  lisbonDate,
  prorationRatioFor,
  todayLisbonDateString,
} from "../billing/billing.utils";
import {
  BillingAutomationService,
  isUsableTrainingPlan,
  resolveMonthlyFee,
  type RegistrationOption,
} from "../billing/billing-automation.service";
import {
  assertAthleteMemberFlags,
  assertBillingEnabled,
  assertKindModule,
  enabledChargeKinds,
  PLANS_MODULE_OFF,
  trainingPlansEnabled,
} from "../billing/module-access";
import { escapeLike, parsePagination } from "../billing/pagination";
import { isUniqueViolation } from "../common/db-errors";
import { stripUndefined } from "../common/strip-undefined";
import { isMediaKey } from "../media/media-folders";
import { ModulesService } from "../modules/modules.service";
import {
  MEMBER_AUDIT_ACTIONS,
  MEMBER_FIELD_LABEL,
  buildMemberHistory,
  parseHistoryLimit,
} from "./member-history";
import {
  DUPLICATE_MEMBER_CODE,
  type DuplicateMatch,
  PHONE_KEY_SQL,
  duplicateMessage,
  normalizeEmailKey,
  normalizePhoneKey,
} from "./duplicates";
import {
  PatchMemberDto,
  PermanentDeleteMemberDto,
  type RegistrationChoiceDto,
  UpsertMemberDto,
} from "./members.dto";
import { deriveRegistrationStatus, type RegistrationStatus } from "../registrations/registration-status";
import { PdfBrandService } from "../pdf";
import { buildMembersCsv, renderMembersPdf, type MemberExportRow } from "./members-export";
import { MembersWelcomeMailer } from "./members-welcome.mailer";
import { nextLeftAt } from "./member-exit";
import {
  derivePeriodPaymentStatus,
  kindsForMemberDebt,
  kindsForMemberList,
  lisbonYearMonth,
  memberExportBasename,
  parseMemberPeriod,
  parsePaymentListFilter,
  paymentFilterSql,
  type PaymentListFilter,
  type PeriodPaymentStatus,
} from "./period-payment";
import { getBrandConfig } from "@vh/shared";

export type MemberActor = { id?: string | null; role?: string | null };

export type MemberTypeFilter = "athlete" | "member" | "both";

export type MemberListFilters = {
  type?: string;
  status?: string;
  planId?: string;
  search?: string;
  page?: string | number;
  limit?: string | number;
  period?: string;
  paymentStatus?: string;
};

export const MEMBER_EXPORT_MAX_ROWS = 5000;

type MemberInput = UpsertMemberDto | PatchMemberDto;

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const NULLABLE_STRING_FIELDS = [
  "email",
  "phone",
  "nif",
  "guardianName",
  "guardianPhone",
  "guardianEmail",
  "memberNumber",
  "notes",
  "personId",
  "address",
  "photoKey",
  "citizenCardNumber",
] as const;

const DUPLICATE_MEMBER_NUMBER = "Já existe um sócio com este número.";
const ALREADY_CONVERTED = "Este pedido de inscrição já foi convertido em atleta.";
const NO_MODALITY = "Escolhe pelo menos uma modalidade.";
const NO_PRICE =
  "As modalidades escolhidas não têm preço definido. Indica a mensalidade deste atleta.";

/** At most this many existing members are returned with a duplicate 409. */
const DUPLICATE_MATCH_CAP = 5;

function planSummary(plan: Plan | undefined | null) {
  if (!plan) return null;
  return {
    id: plan.id,
    name: plan.name,
    kind: plan.kind,
    billingCycle: plan.billingCycle,
    amountCents: plan.amountCents,
    active: plan.active,
  };
}

function normalizeDate(value: string | null | undefined, label: string): string | null | undefined {
  if (value === undefined) return undefined;
  if (value === null) return null;
  const trimmed = value.trim();
  if (trimmed === "") return null;
  if (!DATE_RE.test(trimmed) || Number.isNaN(Date.parse(`${trimmed}T00:00:00Z`))) {
    throw new BadRequestException(`${label} inválida (use o formato AAAA-MM-DD).`);
  }
  return trimmed;
}

/** Trim strings; empty strings become `null`. */
function normalizeStrings<T extends Record<string, unknown>>(data: T): T {
  const out: Record<string, unknown> = { ...data };
  for (const key of NULLABLE_STRING_FIELDS) {
    const value = out[key];
    if (typeof value === "string") {
      const trimmed = value.trim();
      out[key] = trimmed === "" ? null : trimmed;
    }
  }
  if (typeof out.fullName === "string") out.fullName = out.fullName.trim();
  return out as T;
}

/**
 * A member is reachable only through a profile whose module is on (athlete → payments,
 * member → membership). Otherwise it is a 404, exactly as if it did not exist.
 */
export function assertMemberVisible(
  member: Pick<Member, "isAthlete" | "isMember">,
  flags: { payments: boolean; membership: boolean },
): void {
  const visible = (member.isAthlete && flags.payments) || (member.isMember && flags.membership);
  if (!visible) throw new NotFoundException("Membro não encontrado");
}

@Injectable()
export class MembersService {
  private readonly logger = new Logger(MembersService.name);

  constructor(
    @InjectRepository(Member) private readonly members: Repository<Member>,
    @InjectRepository(Plan) private readonly plans: Repository<Plan>,
    @InjectRepository(Charge) private readonly charges: Repository<Charge>,
    @InjectRepository(Payment) private readonly payments: Repository<Payment>,
    @InjectRepository(Enrollment) private readonly enrollments: Repository<Enrollment>,
    @InjectDataSource() private readonly dataSource: DataSource,
    @Inject(ModulesService) private readonly modules: ModulesService,
    @Inject(AuditService) private readonly audit: AuditService,
    @InjectRepository(Person) private readonly people: Repository<Person>,
    @InjectRepository(ReminderLog) private readonly reminderLogs: Repository<ReminderLog>,
    @InjectRepository(AuditLog) private readonly auditLogs: Repository<AuditLog>,
    @InjectRepository(MemberModality) private readonly memberModalities: Repository<MemberModality>,
    @InjectRepository(Modality) private readonly modalities: Repository<Modality>,
    @Inject(BillingAutomationService) private readonly billingAutomation: BillingAutomationService,
    @Inject(MediaService) private readonly media: MediaService,
    @Inject(MembersWelcomeMailer) private readonly welcomeMailer: MembersWelcomeMailer,
    @Optional() @Inject(PdfBrandService) private readonly pdfBrand?: PdfBrandService,
  ) {}

  async list(filters: MemberListFilters) {
    const { page, limit, skip } = parsePagination(filters.page, filters.limit);
    const scoped = await this.scopedFilters(filters);

    const qb = this.members.createQueryBuilder("m");
    this.applyListFilters(qb, filters, scoped);
    qb.orderBy("m.fullName", "ASC").addOrderBy("m.id", "ASC").skip(skip).take(limit);

    const [rows, total] = await qb.getManyAndCount();
    const items = await this.enrich(rows, scoped);
    return { items, total, page, limit, period: scoped.period, paymentStatus: scoped.paymentStatus };
  }

  /**
   * Every athlete/member matching the active filters (not just the current page).
   * `citizenCardNumber` is never written into the file.
   */
  async exportMembers(
    filters: MemberListFilters & { format?: string },
    actor: MemberActor = {},
  ) {
    const format = (filters.format ?? "csv").toLowerCase();
    if (format !== "csv" && format !== "pdf") {
      throw new BadRequestException("Formato inválido (csv ou pdf).");
    }
    const scoped = await this.scopedFilters(filters);
    const qb = this.members.createQueryBuilder("m");
    this.applyListFilters(qb, filters, scoped);
    qb.orderBy("m.fullName", "ASC").addOrderBy("m.id", "ASC").take(MEMBER_EXPORT_MAX_ROWS + 1);
    const fetched = await qb.getMany();
    const truncated = fetched.length > MEMBER_EXPORT_MAX_ROWS;
    const rows = truncated ? fetched.slice(0, MEMBER_EXPORT_MAX_ROWS) : fetched;
    const items = await this.enrich(rows, scoped);
    const exportRows = items.map((item) => this.toExportRow(item, scoped.period));

    const filename = `${memberExportBasename({
      type: filters.type,
      paymentStatus: scoped.paymentStatus,
      period: scoped.period,
    })}.${format}`;
    const subtitle = [
      `Período ${scoped.period}`,
      scoped.paymentStatus === "paid"
        ? "Pagaram"
        : scoped.paymentStatus === "unpaid"
          ? "Em falta"
          : "Todos",
    ].join(" | ");

    let buffer: Buffer;
    let contentType: string;
    if (format === "csv") {
      buffer = Buffer.from(buildMembersCsv(exportRows), "utf8");
      contentType = "text/csv; charset=utf-8";
    } else {
      const brand = (await this.pdfBrand?.loadClubBrand()) ?? { name: getBrandConfig().clubName };
      buffer = await renderMembersPdf(exportRows, {
        title: "Atletas e sócios",
        subtitle,
        brand,
      });
      contentType = "application/pdf";
    }

    await this.safeAudit({
      actorUserId: actor.id ?? null,
      actorRole: actor.role ?? null,
      action: "MEMBERS_EXPORTED",
      entityType: "Member",
      metadata: {
        format,
        count: exportRows.length,
        period: scoped.period,
        paymentStatus: scoped.paymentStatus,
        type: filters.type ?? null,
        truncated,
      },
    });

    return { buffer, contentType, filename, truncated };
  }

  async get(id: string) {
    const flags = await assertBillingEnabled(this.modules);
    const member = await this.requireMember(id);
    assertMemberVisible(member, flags);
    // Only charges/payments of kinds whose module is on (same rule as ChargesService).
    const chargeKinds = enabledChargeKinds(flags);
    const profile = member.isAthlete && member.isMember ? "both" : member.isAthlete ? "athlete" : "member";
    const debtKinds = kindsForMemberDebt(profile, chargeKinds);
    // Named promises keep destructuring aligned with Promise.all order (debt ≠ payments).
    const recentChargesP = this.charges.find({
      where: { memberId: id, kind: In(chargeKinds) },
      order: { dueDate: "DESC" },
      take: 12,
    });
    const openDebtCentsP = this.openDebtCents(id, debtKinds);
    const recentPaymentsP = this.payments
      .createQueryBuilder("p")
      .innerJoin("p.charge", "c")
      .where("p.memberId = :id", { id })
      .andWhere("c.kind IN (:...kinds)", { kinds: chargeKinds })
      .orderBy("p.paidAt", "DESC")
      .addOrderBy("p.id", "ASC")
      .take(12)
      .getMany();
    const enrichP = this.enrich([member], {
      period: lisbonYearMonth(),
      paymentStatus: "all",
      kinds: kindsForMemberList(profile, chargeKinds),
      debtKinds,
      payments: flags.payments,
    });
    const registrationP =
      member.isAthlete && flags.payments ? this.registrationInfo(id) : Promise.resolve(null);
    const [recentCharges, openDebtCents, recentPayments, [item], registration] = await Promise.all([
      recentChargesP,
      openDebtCentsP,
      recentPaymentsP,
      enrichP,
      registrationP,
    ]);
    const plansOn = member.isAthlete && (await trainingPlansEnabled(this.modules));
    return {
      ...item,
      registration,
      // Only with the «plans» module on (the stored value is kept, just not shown, when off).
      ...(plansOn ? { trainingPlanId: member.trainingPlanId ?? null } : {}),
      // Detail-only fields (stripped from list rows by toListItem).
      address: member.address ?? null,
      citizenCardNumber: member.citizenCardNumber ?? null,
      publicationConsentAt: member.publicationConsentAt ?? null,
      publicationConsentBy: member.publicationConsentBy ?? null,
      publicationConsentRole: member.publicationConsentRole ?? null,
      anonymisedAt: member.anonymisedAt ?? null,
      openDebtCents,
      recentCharges,
      recentPayments,
    };
  }

  /**
   * Full chronological timeline of a member (newest first). Same access rules as get():
   * the member must be visible through an enabled module, and only charges / payments /
   * reminders of enabled kinds are included.
   */
  async history(id: string, rawLimit?: string | number) {
    const flags = await assertBillingEnabled(this.modules);
    const member = await this.requireMember(id);
    assertMemberVisible(member, flags);
    const limit = parseHistoryLimit(rawLimit);
    const chargeKinds = enabledChargeKinds(flags);

    // Every charge of an enabled kind: their ids scope the payment / reminder / audit
    // queries, so data of a disabled module never leaks in through a related record.
    const charges = await this.charges.find({
      where: { memberId: id, kind: In(chargeKinds) },
      order: { createdAt: "DESC" },
    });
    const chargeIds = charges.map((c) => c.id);

    const [payments, reminders, audits] = await Promise.all([
      chargeIds.length === 0
        ? Promise.resolve([] as Payment[])
        : this.payments
            .createQueryBuilder("p")
            .where("p.memberId = :id", { id })
            .andWhere("p.chargeId IN (:...chargeIds)", { chargeIds })
            .orderBy("p.paidAt", "DESC")
            .addOrderBy("p.id", "ASC")
            .take(limit)
            .getMany(),
      chargeIds.length === 0
        ? Promise.resolve([] as ReminderLog[])
        : this.reminderLogs
            .createQueryBuilder("r")
            .select(["r.id", "r.chargeId", "r.type", "r.status", "r.sentAt"])
            .where("r.chargeId IN (:...chargeIds)", { chargeIds })
            .orderBy("r.sentAt", "DESC")
            .addOrderBy("r.id", "ASC")
            .take(limit)
            .getMany(),
      this.memberAudits(id, chargeIds, limit),
    ]);

    const planIds = new Set<string>();
    for (const c of charges) {
      if (c.planId) planIds.add(c.planId);
    }
    for (const a of audits) {
      for (const key of [
        "trainingPlanFrom",
        "trainingPlanTo",
        "membershipPlanFrom",
        "membershipPlanTo",
      ]) {
        const value = a.metadata?.[key];
        if (typeof value === "string" && value) planIds.add(value);
      }
    }
    const plans = planIds.size ? await this.plans.find({ where: { id: In([...planIds]) } }) : [];

    return {
      memberId: member.id,
      limit,
      items: buildMemberHistory(
        {
          member,
          charges,
          payments,
          reminders,
          audits,
          planNames: new Map(plans.map((p) => [p.id, p.name])),
        },
        limit,
      ),
    };
  }

  /**
   * Monthly price of a set of modalities and the first payment of a new athlete
   * (registration fee + this month, prorated when the setting is on).
   */
  async pricing(rawModalityIds: string | undefined, rawPlanId?: string) {
    await assertAthleteMemberFlags(this.modules, { isAthlete: true });
    const planId = rawPlanId?.trim() || null;
    let planCents: number | null = null;
    if (planId) {
      if (!(await trainingPlansEnabled(this.modules))) throw new BadRequestException(PLANS_MODULE_OFF);
      planCents = (await this.assertTrainingPlan(planId)).amountCents;
    }
    const ids = (rawModalityIds ?? "")
      .split(",")
      .map((id) => id.trim())
      .filter(Boolean)
      .slice(0, 20);
    const unique = await this.assertModalities(ids);
    const [fee, settings] = await Promise.all([
      this.billingAutomation.suggestedMonthlyForModalities(unique),
      this.billingAutomation.getSettings(),
    ]);
    const today = lisbonDate();
    // Same precedence as billing (the fee typed by hand is added by the form when unpriced).
    const effective = resolveMonthlyFee({ planCents, modalities: fee });
    const monthlyCents = effective.amountCents;
    // Only a part of the month is left: the ratio also applies to a fee typed by hand.
    const ratio = settings.prorateFirstMonth && today.day > 1 ? prorationRatioFor(today) : null;
    const firstMonthCents = ratio ? applyProrationRatio(monthlyCents, ratio) : monthlyCents;
    return {
      period: today.yearMonth,
      monthlyCents,
      firstMonthCents,
      prorationRatio: ratio,
      priced: monthlyCents > 0,
      missingPriceGroup: effective.missingPriceGroup,
      feeSource: effective.source,
      registrationFeeCents: settings.registrationFeeCents,
    };
  }

  /**
   * Members (any status, athletes and sócios) with the same normalised email or phone.
   * `excludeId` leaves the member being edited out.
   */
  async findDuplicates(
    input: { email?: string | null; phone?: string | null },
    excludeId?: string,
  ): Promise<DuplicateMatch[]> {
    const email = normalizeEmailKey(input.email);
    const phone = normalizePhoneKey(input.phone);
    if (!email && !phone) return [];
    const clauses: string[] = [];
    const params: Record<string, string> = {};
    if (email) {
      clauses.push("LOWER(TRIM(m.email)) = :dupEmail");
      params.dupEmail = email;
    }
    if (phone) {
      clauses.push(`${PHONE_KEY_SQL("m.phone")} = :dupPhone`);
      params.dupPhone = phone;
    }
    const qb = this.members
      .createQueryBuilder("m")
      .where(`(${clauses.join(" OR ")})`, params)
      .orderBy("m.fullName", "ASC")
      .addOrderBy("m.id", "ASC")
      .take(DUPLICATE_MATCH_CAP);
    if (excludeId) qb.andWhere("m.id <> :excludeId", { excludeId });
    const rows = await qb.getMany();
    return rows.map((m) => ({
      id: m.id,
      fullName: m.fullName,
      status: m.status,
      isAthlete: m.isAthlete,
      isMember: m.isMember,
      matchedBy: [
        ...(email && normalizeEmailKey(m.email) === email ? (["email"] as const) : []),
        ...(phone && normalizePhoneKey(m.phone) === phone ? (["phone"] as const) : []),
      ],
    }));
  }

  /**
   * «Novo atleta» (and «Novo sócio»): in one transaction the member, their modalities, the
   * public request link and, for an ACTIVE athlete with payments on, the registration (as
   * chosen) and this month's monthly charge. A member with the same email / phone is a 409
   * carrying the matches, unless `force` is set.
   */
  async create(dto: UpsertMemberDto, actor: MemberActor = {}) {
    const data = this.normalize(dto);
    const modalityIds = data.modalityIds;
    const isAthlete = Boolean(data.isAthlete);
    const isMember = Boolean(data.isMember);
    this.assertProfile(isAthlete, isMember);
    const flags = await assertBillingEnabled(this.modules);
    await assertAthleteMemberFlags(this.modules, { isAthlete, isMember });
    const uniqueModalities = modalityIds ? await this.assertModalities(modalityIds) : [];
    if (isAthlete && uniqueModalities.length === 0) throw new BadRequestException(NO_MODALITY);
    const registration = isAthlete ? this.registrationOption(data.registration) : null;
    const monthlyFeeCents = isAthlete ? (data.monthlyFeeCents ?? null) : null;
    const trainingPlanId = (await this.resolveTrainingPlan(data.trainingPlanId, isAthlete)) ?? null;
    // A training plan has its own price: the modalities need none.
    if (isAthlete && flags.payments && monthlyFeeCents == null && !trainingPlanId) {
      const fee = await this.billingAutomation.suggestedMonthlyForModalities(uniqueModalities);
      if (fee.suggestedAmountCents <= 0) throw new BadRequestException(NO_PRICE);
    }

    const resolved = await this.resolvePlans({
      isAthlete,
      isMember,
      membershipPlanId: data.membershipPlanId ?? null,
    });
    if (data.personId) await this.assertPersonExists(data.personId);
    const enrollment = data.enrollmentId ? await this.requireConvertibleEnrollment(data.enrollmentId) : null;

    if (!data.force) {
      const matches = await this.findDuplicates({ email: data.email, phone: data.phone });
      if (matches.length) {
        throw new ConflictException({
          statusCode: 409,
          error: "Conflict",
          code: DUPLICATE_MEMBER_CODE,
          message: duplicateMessage(matches),
          matches,
        });
      }
    }

    const entity = this.members.create({
      fullName: data.fullName as string,
      email: data.email ?? null,
      phone: data.phone ?? null,
      nif: data.nif ?? null,
      birthDate: data.birthDate ?? null,
      guardianName: data.guardianName ?? null,
      guardianPhone: data.guardianPhone ?? null,
      guardianEmail: data.guardianEmail ?? null,
      isAthlete,
      isMember,
      memberNumber: isMember ? (data.memberNumber ?? null) : null,
      status: data.status ?? MemberStatus.ACTIVE,
      leftAt: nextLeftAt(null, data.status ?? MemberStatus.ACTIVE, todayLisbonDateString()),
      trainingPlanId,
      membershipPlanId: resolved.membershipPlanId,
      monthlyFeeCents,
      personId: data.personId ?? null,
      notes: data.notes ?? null,
      photoKey: data.photoKey ?? null,
      address: data.address ?? null,
      citizenCardNumber: data.citizenCardNumber ?? null,
      joinedAt: data.joinedAt ?? todayLisbonDateString(),
      enrollmentId: enrollment?.id ?? null,
    });
    // Member, modalities, request link and first charges commit together, or not at all.
    const { saved, billing } = await this.dataSource.transaction(async (manager) => {
      const row = await this.saveMember(entity, manager);
      if (uniqueModalities.length) await this.syncModalities(row.id, uniqueModalities, manager);
      if (enrollment) {
        await manager.update(Enrollment, { id: enrollment.id }, { status: EnrollmentStatus.HANDLED });
      }
      const charges =
        row.isAthlete && registration
          ? await this.billingAutomation.ensureAthleteOnCreate(row.id, manager, actor, registration)
          : null;
      return { saved: row, billing: charges };
    });

    await this.safeAudit({
      actorUserId: actor.id ?? null,
      actorRole: actor.role ?? null,
      action: MEMBER_AUDIT_ACTIONS.CREATED,
      entityType: "Member",
      entityId: saved.id,
      metadata: {
        isAthlete,
        isMember,
        registration: registration?.mode ?? null,
        monthlyFeeOverride: monthlyFeeCents != null,
        forcedDuplicate: Boolean(data.force),
        enrollmentId: enrollment?.id ?? null,
      },
    });
    if (enrollment) {
      await this.safeAudit({
        actorUserId: actor.id ?? null,
        actorRole: actor.role ?? null,
        action: "ENROLLMENT_CONVERTED",
        entityType: "Member",
        entityId: saved.id,
        metadata: { enrollmentId: enrollment.id },
      });
    }
    if (isAthlete && data.sendWelcomeEmail && saved.email?.trim()) {
      void this.welcomeMailer.sendAthleteWelcome({
        to: saved.email,
        fullName: saved.fullName,
        modalityIds: uniqueModalities,
        registration,
        billing: billing ? { registration: billing.registration, monthly: billing.monthly } : null,
      });
    }
    return {
      ...saved,
      billing: { paymentsEnabled: flags.payments, ...(billing ?? { registration: null, monthly: null }) },
    };
  }

  async patch(id: string, dto: PatchMemberDto, actor: MemberActor = {}) {
    const flags = await assertBillingEnabled(this.modules);
    const existing = await this.requireMember(id);
    assertMemberVisible(existing, flags);
    if (existing.anonymisedAt) {
      throw new ConflictException("Este atleta foi anonimizado e já não pode ser editado.");
    }
    const data = stripUndefined(this.normalize(dto)) as Partial<PatchMemberDto>;
    const modalityIds = data.modalityIds;
    delete data.modalityIds;
    if (modalityIds) await this.assertModalities(modalityIds);

    // Changing athlete-only fields needs «payments»; member-only fields need «membership».
    // Values equal to the stored ones are not changes (full-form submissions stay valid).
    const changes = <K extends keyof Member>(key: K, value: unknown) =>
      value !== undefined && value !== existing[key];
    if (
      !flags.payments &&
      (changes("isAthlete", data.isAthlete) || changes("monthlyFeeCents", data.monthlyFeeCents))
    ) {
      throw new ForbiddenException("O módulo «payments» está desativado.");
    }
    if (
      !flags.membership &&
      (changes("isMember", data.isMember) ||
        changes("membershipPlanId", data.membershipPlanId) ||
        changes("memberNumber", data.memberNumber))
    ) {
      throw new ForbiddenException("O módulo «membership» está desativado.");
    }
    if (changes("personId", data.personId)) await this.assertPersonExists(data.personId);
    // Plan fields only exist with the «plans» module on; turning it off keeps stored plans.
    const plansOn = await trainingPlansEnabled(this.modules);
    if (data.trainingPlanId !== undefined) {
      if (!plansOn) throw new BadRequestException(PLANS_MODULE_OFF);
      if (data.trainingPlanId && changes("trainingPlanId", data.trainingPlanId)) {
        await this.assertTrainingPlan(data.trainingPlanId);
      }
    }

    const isAthlete = data.isAthlete ?? existing.isAthlete;
    const isMember = data.isMember ?? existing.isMember;
    this.assertProfile(isAthlete, isMember);
    if (isAthlete && modalityIds && (await this.assertModalities(modalityIds)).length === 0) {
      throw new BadRequestException(NO_MODALITY);
    }
    const enrollmentId = data.enrollmentId;
    delete data.enrollmentId;
    const enrollment =
      enrollmentId && enrollmentId !== existing.enrollmentId
        ? await this.requireConvertibleEnrollment(enrollmentId)
        : null;
    if (enrollment && existing.enrollmentId) {
      throw new ConflictException("Este atleta já está ligado a outro pedido de inscrição.");
    }

    const resolved = await this.resolvePlans({
      isAthlete,
      isMember,
      membershipPlanId:
        data.membershipPlanId !== undefined ? data.membershipPlanId : existing.membershipPlanId,
      // Only validate plan ids that are being changed in this request (resending the
      // stored id is not a change, and must not trip the module / inactive-plan checks).
      validateMembership: changes("membershipPlanId", data.membershipPlanId),
    });

    const before = { ...existing };
    Object.assign(existing, data, {
      isAthlete,
      isMember,
      membershipPlanId: resolved.membershipPlanId,
    });
    existing.leftAt = nextLeftAt(before, existing.status, todayLisbonDateString());
    if (!isMember) existing.memberNumber = null;
    if (!isAthlete) existing.monthlyFeeCents = null;
    if (!isAthlete && plansOn) existing.trainingPlanId = null;
    if (enrollment) existing.enrollmentId = enrollment.id;
    // Drop relation objects that could override the foreign keys on save.
    delete existing.trainingPlan;
    delete existing.membershipPlan;
    const statusToActive =
      before.status !== MemberStatus.ACTIVE && existing.status === MemberStatus.ACTIVE;
    const becameAthlete = !before.isAthlete && isAthlete;
    // Coming back (PAUSED / LEFT → ACTIVE) as an athlete: only this month's fee.
    const reactivating = statusToActive && before.isAthlete;

    const { saved, modalitiesChanged } = await this.dataSource.transaction(async (manager) => {
      const row = await this.saveMember(existing, manager);
      // A modality change applies from the next monthly charge (no mid-month recompute).
      const changed = modalityIds
        ? await this.syncModalities(id, modalityIds, manager)
        : false;
      if (enrollment) {
        await manager.update(Enrollment, { id: enrollment.id }, { status: EnrollmentStatus.HANDLED });
      }
      if ((becameAthlete || statusToActive) && row.isAthlete && row.status === MemberStatus.ACTIVE) {
        await this.billingAutomation.ensureBillingForActiveAthlete(
          id,
          { reactivating },
          manager,
          actor,
        );
      }
      return { saved: row, modalitiesChanged: changed };
    });
    await this.recordMemberUpdate(id, before, existing, actor, modalitiesChanged);
    if (enrollment) {
      await this.safeAudit({
        actorUserId: actor.id ?? null,
        actorRole: actor.role ?? null,
        action: "ENROLLMENT_CONVERTED",
        entityType: "Member",
        entityId: id,
        metadata: { enrollmentId: enrollment.id, reactivated: statusToActive },
      });
    }
    return saved;
  }

  /**
   * SUPER_ADMIN only (enforced by the controller): permanently erase an archived (LEFT)
   * athlete and their financial / join / notification rows. Never touches Better Auth users
   * (there is no FK — siblings that share the same email stay). Member photo is removed
   * from storage after commit (best-effort).
   */
  async removePermanently(id: string, dto: PermanentDeleteMemberDto, actor: MemberActor = {}) {
    const flags = await assertBillingEnabled(this.modules);
    const confirmName = (dto.confirmName ?? "").trim();
    if (!confirmName) {
      throw new BadRequestException("Indique o nome do atleta para confirmar.");
    }

    let photoKey: string | null = null;
    let fullName = "";
    const counts = await this.dataSource.transaction(async (manager) => {
      const memberRepo = manager.getRepository(Member);
      const existing = await memberRepo
        .createQueryBuilder("m")
        .setLock("pessimistic_write")
        .where("m.id = :id", { id })
        .getOne();
      if (!existing) throw new NotFoundException("Membro não encontrado");
      assertMemberVisible(existing, flags);

      if (existing.status !== MemberStatus.LEFT) {
        throw new ConflictException("Só é possível eliminar definitivamente atletas arquivados.");
      }
      if (existing.fullName.trim() !== confirmName) {
        throw new BadRequestException("O nome indicado não coincide com o do atleta.");
      }

      fullName = existing.fullName.trim();
      photoKey = existing.photoKey;

      const paymentRepo = manager.getRepository(Payment);
      const chargeRepo = manager.getRepository(Charge);
      const modalityRepo = manager.getRepository(MemberModality);
      const recipientRepo = manager.getRepository(NotificationRecipient);
      const notificationRepo = manager.getRepository(Notification);

      const [paymentCount, chargeCount, modalityCount, recipientCount] = await Promise.all([
        paymentRepo.count({ where: { memberId: id } }),
        chargeRepo.count({ where: { memberId: id } }),
        modalityRepo.count({ where: { memberId: id } }),
        recipientRepo.count({ where: { memberId: id } }),
      ]);

      // Payments first (RESTRICT on Member); Charge delete also cascades remaining Payment rows.
      if (paymentCount > 0) {
        await paymentRepo.delete({ memberId: id });
      }
      if (chargeCount > 0) {
        await chargeRepo.delete({ memberId: id });
      }
      if (modalityCount > 0) {
        await modalityRepo.delete({ memberId: id });
      }
      if (recipientCount > 0) {
        await recipientRepo.delete({ memberId: id });
      }

      // Soft refs in Notification.audienceParams.memberIds — drop this id only.
      const notifications = await notificationRepo
        .createQueryBuilder("n")
        .where(`jsonb_exists(n."audienceParams" -> 'memberIds', :id)`, { id })
        .getMany();
      let notificationsUpdated = 0;
      for (const n of notifications) {
        const params = { ...(n.audienceParams ?? {}) };
        const ids = Array.isArray(params.memberIds)
          ? (params.memberIds as unknown[]).filter((x) => x !== id)
          : [];
        params.memberIds = ids;
        n.audienceParams = params;
        await notificationRepo.save(n);
        notificationsUpdated += 1;
      }

      await memberRepo.delete({ id });

      await this.audit.record(
        {
          actorUserId: actor.id ?? null,
          actorRole: actor.role ?? null,
          action: MEMBER_AUDIT_ACTIONS.PERMANENTLY_DELETED,
          entityType: "Member",
          entityId: id,
          metadata: {
            fullName,
            payments: paymentCount,
            charges: chargeCount,
            modalities: modalityCount,
            notificationRecipients: recipientCount,
            notificationsUpdated,
          },
        },
        manager,
      );

      this.logger.log(
        JSON.stringify({
          msg: "member_permanently_deleted",
          memberId: id,
          fullName,
          actorUserId: actor.id ?? null,
          payments: paymentCount,
          charges: chargeCount,
          modalities: modalityCount,
          notificationRecipients: recipientCount,
          notificationsUpdated,
        }),
      );

      return {
        payments: paymentCount,
        charges: chargeCount,
        modalities: modalityCount,
        notificationRecipients: recipientCount,
        notificationsUpdated,
      };
    });

    await this.media.tryDeleteMemberPhoto(photoKey);

    return { ok: true as const, fullName, ...counts };
  }

  /**
   * Archive (status LEFT) when there is billing history, otherwise delete.
   * The member row is locked FOR UPDATE, which conflicts with the key-share lock a
   * concurrent charge INSERT takes on it, so the history check cannot race generate().
   * (Charge/Payment → Member are ON DELETE RESTRICT: history is never cascaded away.)
   */
  async remove(id: string, actor: MemberActor = {}) {
    const flags = await assertBillingEnabled(this.modules);
    return this.dataSource.transaction(async (manager) => {
      const memberRepo = manager.getRepository(Member);
      const existing = await memberRepo
        .createQueryBuilder("m")
        .setLock("pessimistic_write")
        .where("m.id = :id", { id })
        .getOne();
      if (!existing) throw new NotFoundException("Membro não encontrado");
      assertMemberVisible(existing, flags);

      const [chargeCount, paymentCount] = await Promise.all([
        manager.getRepository(Charge).count({ where: { memberId: id } }),
        manager.getRepository(Payment).count({ where: { memberId: id } }),
      ]);
      if (chargeCount > 0 || paymentCount > 0) {
        const statusFrom = existing.status;
        existing.leftAt = nextLeftAt(existing, MemberStatus.LEFT, todayLisbonDateString());
        existing.status = MemberStatus.LEFT;
        const saved = await memberRepo.save(existing);
        if (statusFrom !== MemberStatus.LEFT) {
          await this.safeAudit({
            actorUserId: actor.id ?? null,
            actorRole: actor.role ?? null,
            action: MEMBER_AUDIT_ACTIONS.ARCHIVED,
            entityType: "Member",
            entityId: id,
            metadata: { statusFrom, statusTo: MemberStatus.LEFT },
          });
        }
        return saved;
      }
      await memberRepo.delete({ id });
      return { ok: true };
    });
  }

  // ── helpers ──────────────────────────────────────────────────────────────

  /** Registration choice of a new athlete; EXEMPT needs a short reason. */
  private registrationOption(choice: RegistrationChoiceDto | undefined): RegistrationOption {
    if (!choice || choice.mode === "CHARGE") {
      return { mode: "CHARGE", amountCents: choice?.amountCents ?? null };
    }
    if (choice.mode === "LEGACY") return { mode: "LEGACY" };
    const reason = choice.reason?.trim();
    if (!reason) throw new BadRequestException("Indica o motivo da isenção da inscrição.");
    return { mode: "EXEMPT", reason };
  }

  /** A public request that can still become an athlete: exists, not erased, not converted. */
  private async requireConvertibleEnrollment(enrollmentId: string): Promise<Enrollment> {
    const enrollment = await this.enrollments.findOneBy({ id: enrollmentId });
    if (!enrollment || enrollment.erasedAt) {
      throw new NotFoundException("Pedido de inscrição não encontrado.");
    }
    const already = await this.members.findOneBy({ enrollmentId });
    if (already) throw new ConflictException(ALREADY_CONVERTED);
    return enrollment;
  }

  /** The athlete's registration (REGISTRATION / INSCRICAO) and its derived status. */
  private async registrationInfo(memberId: string): Promise<{
    status: RegistrationStatus;
    chargeId: string | null;
    amountCents: number;
    owedCents: number;
    paidAt: string | null;
    waiverReason: string | null;
    waiverNote: string | null;
  }> {
    const charge = await this.charges.findOne({
      where: { memberId, kind: ChargeKind.REGISTRATION, period: REGISTRATION_PERIOD },
    });
    const status = deriveRegistrationStatus(charge);
    if (!charge) {
      return { status, chargeId: null, amountCents: 0, owedCents: 0, paidAt: null, waiverReason: null, waiverNote: null };
    }
    const raw = await this.payments
      .createQueryBuilder("p")
      .select("COALESCE(SUM(p.amountCents), 0)", "sum")
      .addSelect(`MAX(p."paidAt")`, "paidAt")
      .where("p.chargeId = :id", { id: charge.id })
      .getRawOne<{ sum: string; paidAt: Date | string | null }>();
    const paid = Number(raw?.sum ?? 0);
    const paidAt = raw?.paidAt instanceof Date ? raw.paidAt.toISOString() : raw?.paidAt ? String(raw.paidAt) : null;
    return {
      status,
      chargeId: charge.id,
      amountCents: charge.amountCents,
      owedCents: status === "OWED" ? Math.max(0, charge.amountCents - paid) : 0,
      paidAt: status === "PAID" ? paidAt : null,
      waiverReason: charge.waiverReason ?? null,
      waiverNote: charge.waivedReason ?? null,
    };
  }

  /**
   * Audit rows about this member: its own record, its charges (waives), and voided
   * payments of its charges. PAYMENT_RECORDED is skipped: the Payment row itself is
   * already in the timeline.
   */
  private async memberAudits(memberId: string, chargeIds: string[], limit: number) {
    const scope = [`(a.entityType = 'Member' AND a.entityId = :memberId)`];
    if (chargeIds.length > 0) {
      scope.push(`(a.entityType = 'Charge' AND a.entityId IN (:...chargeIds))`);
      scope.push(
        `(a.action = 'PAYMENT_VOIDED' AND a.metadata ->> 'chargeId' IN (:...chargeIds))`,
      );
    }
    return this.auditLogs
      .createQueryBuilder("a")
      .select([
        "a.id",
        "a.action",
        "a.entityType",
        "a.entityId",
        "a.actorRole",
        "a.metadata",
        "a.createdAt",
      ])
      .where(`(${scope.join(" OR ")})`, { memberId, chargeIds })
      .andWhere(`a.action <> 'PAYMENT_RECORDED'`)
      .orderBy("a.createdAt", "DESC")
      .addOrderBy("a.id", "ASC")
      .take(limit)
      .getMany();
  }

  /**
   * MEMBER_UPDATED with the *names* of the changed fields (never their values, which can
   * be personal data); status and plan ids are kept so the timeline can describe them.
   */
  private async recordMemberUpdate(
    id: string,
    before: Partial<Member>,
    after: Partial<Member>,
    actor: MemberActor,
    modalitiesChanged = false,
  ) {
    const fields = Object.keys(MEMBER_FIELD_LABEL).filter((key) => {
      if (key === "modalities" || key === "citizenCardNumber") return false;
      const a = before[key as keyof Member];
      const b = after[key as keyof Member];
      return (a ?? null) !== (b ?? null);
    });
    if (modalitiesChanged) fields.push("modalities");
    if (fields.length === 0) return;
    const metadata: Record<string, unknown> = { fields };
    if (fields.includes("status")) {
      metadata.statusFrom = before.status;
      metadata.statusTo = after.status;
    }
    if (fields.includes("trainingPlanId")) {
      metadata.trainingPlanFrom = before.trainingPlanId ?? null;
      metadata.trainingPlanTo = after.trainingPlanId ?? null;
    }
    if (fields.includes("membershipPlanId")) {
      metadata.membershipPlanFrom = before.membershipPlanId ?? null;
      metadata.membershipPlanTo = after.membershipPlanId ?? null;
    }
    await this.safeAudit({
      actorUserId: actor.id ?? null,
      actorRole: actor.role ?? null,
      action: MEMBER_AUDIT_ACTIONS.UPDATED,
      entityType: "Member",
      entityId: id,
      metadata,
    });
  }

  /** Profile-change audit is informative: a failed write must not fail the saved change. */
  private async safeAudit(input: AuditInput) {
    try {
      await this.audit.record(input);
    } catch (error) {
      this.logger.warn(
        `Falha ao registar auditoria ${input.action}: ${error instanceof Error ? error.name : "erro"}`,
      );
    }
  }

  private normalize<T extends MemberInput>(dto: T): T {
    const data = normalizeStrings({ ...dto }) as T;
    const birthDate = normalizeDate(data.birthDate, "Data de nascimento");
    const joinedAt = normalizeDate(data.joinedAt, "Data de adesão");
    if (birthDate !== undefined) data.birthDate = birthDate;
    if (joinedAt !== undefined) data.joinedAt = joinedAt;
    if (typeof data.membershipPlanId === "string" && data.membershipPlanId.trim() === "") {
      data.membershipPlanId = null;
    }
    if (typeof data.trainingPlanId === "string") data.trainingPlanId = data.trainingPlanId.trim() || null;
    if (typeof data.enrollmentId === "string") data.enrollmentId = data.enrollmentId.trim() || null;
    if (data.fullName !== undefined && data.fullName === "") {
      throw new BadRequestException("O nome não pode ficar vazio.");
    }
    if (data.photoKey !== undefined) data.photoKey = this.normalizePhotoKey(data.photoKey);
    return data;
  }

  /** Presigned key in the `members` folder, or null. The card number is never logged. */
  private normalizePhotoKey(value: string | null | undefined): string | null | undefined {
    if (value === undefined) return undefined;
    if (value === null || value === "") return null;
    if (!isMediaKey(value) || !value.startsWith("members/")) {
      throw new BadRequestException("Foto inválida. Envia um JPEG, PNG, WebP ou AVIF (máx. 10 MB).");
    }
    return value;
  }

  private assertProfile(isAthlete: boolean, isMember: boolean) {
    if (!isAthlete && !isMember) {
      throw new BadRequestException("Indique pelo menos um perfil: atleta ou sócio.");
    }
  }

  /**
   * Validate plan kinds and clear plan ids that do not apply to the member's
   * profile (athlete → training plan, member → membership plan).
   */
  /**
   * Validate the membership plan and clear it when the member is not a sócio. Athletes have
   * no plan: their monthly fee comes from their modalities.
   */
  private async resolvePlans(input: {
    isAthlete: boolean;
    isMember: boolean;
    membershipPlanId: string | null;
    validateMembership?: boolean;
  }): Promise<{ membershipPlanId: string | null }> {
    const membershipPlanId = input.isMember ? input.membershipPlanId : null;
    if (membershipPlanId && input.validateMembership !== false) {
      await this.assertPlanKind(membershipPlanId, PlanKind.MEMBERSHIP);
    }
    return { membershipPlanId: membershipPlanId ?? null };
  }

  /**
   * Training plan of a create: undefined when not sent; a pt-PT 400 while the «plans» module
   * is off; null for non-athletes; otherwise a usable (active, monthly) training plan id.
   */
  private async resolveTrainingPlan(
    value: string | null | undefined,
    isAthlete: boolean,
  ): Promise<string | null | undefined> {
    if (value === undefined) return undefined;
    if (!(await trainingPlansEnabled(this.modules))) throw new BadRequestException(PLANS_MODULE_OFF);
    if (!isAthlete || !value) return null;
    await this.assertTrainingPlan(value);
    return value;
  }

  /** An athlete's plan must be an active, monthly TRAINING plan. */
  private async assertTrainingPlan(planId: string): Promise<Plan> {
    const plan = await this.plans.findOneBy({ id: planId });
    if (!plan) throw new BadRequestException("Plano não encontrado.");
    if (!plan.active) {
      throw new BadRequestException(`O plano «${plan.name}» está inativo e não pode ser atribuído.`);
    }
    if (!isUsableTrainingPlan(plan)) {
      throw new BadRequestException("O plano de um atleta tem de ser um plano de treino mensal.");
    }
    return plan;
  }

  private async assertPlanKind(planId: string, kind: PlanKind) {
    const plan = await this.plans.findOneBy({ id: planId });
    if (!plan) throw new BadRequestException("Plano não encontrado.");
    // generate() skips inactive plans, so assigning one would silently never bill.
    if (!plan.active) {
      throw new BadRequestException(`O plano «${plan.name}» está inativo e não pode ser atribuído.`);
    }
    if (plan.kind !== kind) {
      throw new BadRequestException("O plano de sócio tem de ser do tipo MEMBERSHIP.");
    }
    await assertKindModule(this.modules, kind);
  }

  private async saveMember(entity: Member, manager?: EntityManager) {
    const repo = manager ? manager.withRepository(this.members) : this.members;
    try {
      return await repo.save(entity);
    } catch (error) {
      if (isUniqueViolation(error)) {
        throw new ConflictException(this.conflictMessage(error, DUPLICATE_MEMBER_NUMBER));
      }
      throw error;
    }
  }

  private conflictMessage(error: unknown, fallback: string): string {
    const detail = String(
      (error as { driverError?: { constraint?: string; detail?: string } })?.driverError
        ?.constraint ?? "",
    );
    if (detail.includes("enrollmentId")) return ALREADY_CONVERTED;
    if (detail.includes("memberNumber")) return DUPLICATE_MEMBER_NUMBER;
    return fallback;
  }

  /** 400 instead of letting the Person FK raise 23503 (500). */
  private async assertPersonExists(personId: string | null | undefined) {
    if (!personId) return;
    const exists = await this.people.exists({ where: { id: personId } });
    if (!exists) throw new BadRequestException("Pessoa (lutador / treinador) não encontrada.");
  }

  private async requireMember(id: string) {
    const member = await this.members.findOneBy({ id });
    if (!member) throw new NotFoundException("Membro não encontrado");
    return member;
  }

  private async scopedFilters(filters: MemberListFilters) {
    const flags = await assertBillingEnabled(this.modules);
    const type = filters.type as MemberTypeFilter | undefined;
    if (type && !["athlete", "member", "both"].includes(type)) {
      throw new BadRequestException("Filtro «type» inválido (athlete, member ou both).");
    }
    if (filters.status && !(Object.values(MemberStatus) as string[]).includes(filters.status)) {
      throw new BadRequestException("Filtro «status» inválido.");
    }
    await assertAthleteMemberFlags(this.modules, {
      isAthlete: type === "athlete" || type === "both",
      isMember: type === "member" || type === "both",
    });
    const period = parseMemberPeriod(filters.period);
    const paymentStatus = parsePaymentListFilter(filters.paymentStatus);
    const enabled = enabledChargeKinds(flags);
    const kinds = kindsForMemberList(type, enabled);
    const debtKinds = kindsForMemberDebt(type, enabled);
    return { ...flags, type, period, paymentStatus, kinds, debtKinds };
  }

  private applyListFilters(
    qb: { andWhere: (clause: string, params?: object) => unknown },
    filters: MemberListFilters,
    scoped: {
      payments: boolean;
      membership: boolean;
      type?: MemberTypeFilter;
      period: string;
      paymentStatus: PaymentListFilter;
      kinds: ChargeKind[];
    },
  ) {
    const { type } = scoped;
    if (type === "athlete") qb.andWhere("m.isAthlete = true");
    if (type === "member") qb.andWhere("m.isMember = true");
    if (type === "both") qb.andWhere("m.isAthlete = true AND m.isMember = true");
    if (!type) {
      if (!scoped.payments) qb.andWhere("m.isMember = true");
      if (!scoped.membership) qb.andWhere("m.isAthlete = true");
    }
    if (filters.status) qb.andWhere("m.status = :status", { status: filters.status });
    if (filters.planId) {
      qb.andWhere("m.membershipPlanId = :planId", { planId: filters.planId });
    }
    const search = filters.search?.trim();
    if (search) {
      qb.andWhere(
        `(m.fullName ILIKE :q ESCAPE '\\' OR m.email ILIKE :q ESCAPE '\\' OR m.phone ILIKE :q ESCAPE '\\' ` +
          `OR m.memberNumber ILIKE :q ESCAPE '\\' OR m.nif ILIKE :q ESCAPE '\\')`,
        { q: `%${escapeLike(search)}%` },
      );
    }
    const paymentSql = paymentFilterSql(scoped.paymentStatus, {
      includeRegistrationDebt: scoped.payments,
    });
    if (paymentSql && scoped.kinds.length > 0) {
      qb.andWhere(paymentSql, { payPeriod: scoped.period, payKinds: scoped.kinds });
    }
  }

  private async enrich(
    rows: Member[],
    scoped: {
      period: string;
      paymentStatus: PaymentListFilter;
      kinds: ChargeKind[];
      debtKinds: ChargeKind[];
      payments: boolean;
    },
  ) {
    const ids = rows.map((m) => m.id);
    const [planMap, overdueMap, periodMap, modalityMap, registrationDebt] = await Promise.all([
      this.loadPlanMap(rows),
      this.overdueCounts(ids, scoped.debtKinds),
      this.periodSnapshots(ids, scoped.period, scoped.kinds),
      this.activeModalities(ids),
      scoped.payments ? this.registrationDebtMap(ids) : Promise.resolve(new Map<string, number>()),
    ]);
    return rows.map((m) => {
      const snap = periodMap.get(m.id);
      const status: PeriodPaymentStatus = snap?.status ?? "NONE";
      const modalities = modalityMap.get(m.id) ?? [];
      const registrationDebtCents = registrationDebt.get(m.id);
      return {
        ...this.toListItem(m, planMap, overdueMap.get(m.id) ?? 0),
        period: scoped.period,
        periodPaymentStatus: status,
        periodAmountCents: snap?.amountCents ?? 0,
        periodPaidAt: snap?.paidAt ?? null,
        registrationDebt: registrationDebtCents !== undefined,
        registrationDebtCents,
        modalityIds: modalities.map((mod) => mod.id),
        modalities,
      };
    });
  }

  /** Sum of remaining cents on every open charge of the given kinds (not a page of rows). */
  private async openDebtCents(memberId: string, kinds: ChargeKind[]): Promise<number> {
    if (!kinds.length) return 0;
    const raw = await this.charges
      .createQueryBuilder("c")
      .select(
        `COALESCE(SUM(GREATEST(0, c."amountCents" - COALESCE((SELECT SUM(p."amountCents") FROM "Payment" p WHERE p."chargeId" = c.id), 0))), 0)`,
        "sum",
      )
      .where("c.memberId = :memberId", { memberId })
      .andWhere("c.kind IN (:...kinds)", { kinds })
      .andWhere("c.status IN (:...statuses)", {
        statuses: [ChargeStatus.PENDING, ChargeStatus.PARTIAL],
      })
      .getRawOne<{ sum: string }>();
    return Math.max(0, Number(raw?.sum ?? 0));
  }

  /** Open REGISTRATION remaining cents by member id (any period). */
  private async registrationDebtMap(memberIds: string[]): Promise<Map<string, number>> {
    const map = new Map<string, number>();
    if (!memberIds.length) return map;
    const raw = await this.charges
      .createQueryBuilder("c")
      .select("c.memberId", "memberId")
      .addSelect(
        `COALESCE(SUM(GREATEST(0, c."amountCents" - COALESCE((SELECT SUM(p."amountCents") FROM "Payment" p WHERE p."chargeId" = c.id), 0))), 0)`,
        "remaining",
      )
      .where("c.memberId IN (:...memberIds)", { memberIds })
      .andWhere("c.kind = :kind", { kind: ChargeKind.REGISTRATION })
      .andWhere("c.status IN (:...statuses)", {
        statuses: [ChargeStatus.PENDING, ChargeStatus.PARTIAL],
      })
      .groupBy("c.memberId")
      .getRawMany<{ memberId: string; remaining: string }>();
    for (const r of raw) map.set(r.memberId, Math.max(0, Number(r.remaining ?? 0)));
    return map;
  }

  private async periodSnapshots(memberIds: string[], period: string, kinds: ChargeKind[]) {
    const map = new Map<
      string,
      { status: PeriodPaymentStatus; amountCents: number; paidAt: string | null }
    >();
    if (!memberIds.length || !kinds.length) return map;
    const today = todayLisbonDateString();
    const raw = await this.charges
      .createQueryBuilder("c")
      .select("c.memberId", "memberId")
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
      .where("c.memberId IN (:...memberIds)", { memberIds })
      .andWhere("c.period = :period", { period })
      .andWhere("c.kind IN (:...kinds)", { kinds })
      .groupBy("c.memberId")
      .setParameter("today", today)
      .getRawMany<{
        memberId: string;
        total: string;
        paid: string;
        pending: string;
        partial: string;
        waived: string;
        overdue: string;
        amountCents: string;
      }>();

    const paidAt = await this.charges
      .createQueryBuilder("c")
      .innerJoin("Payment", "p", 'p."chargeId" = c.id')
      .select("c.memberId", "memberId")
      .addSelect(`MAX(p."paidAt")`, "paidAt")
      .where("c.memberId IN (:...memberIds)", { memberIds })
      .andWhere("c.period = :period", { period })
      .andWhere("c.kind IN (:...kinds)", { kinds })
      .groupBy("c.memberId")
      .getRawMany<{ memberId: string; paidAt: Date | string | null }>();
    const paidAtMap = new Map(
      paidAt.map((r) => [
        r.memberId,
        r.paidAt instanceof Date ? r.paidAt.toISOString() : r.paidAt ? String(r.paidAt) : null,
      ]),
    );

    for (const row of raw) {
      const counts = {
        total: Number(row.total ?? 0),
        paid: Number(row.paid ?? 0),
        pending: Number(row.pending ?? 0),
        partial: Number(row.partial ?? 0),
        waived: Number(row.waived ?? 0),
        overdue: Number(row.overdue ?? 0),
      };
      map.set(row.memberId, {
        status: derivePeriodPaymentStatus(counts),
        amountCents: Number(row.amountCents ?? 0),
        paidAt: paidAtMap.get(row.memberId) ?? null,
      });
    }
    return map;
  }

  private async activeModalities(memberIds: string[]) {
    const map = new Map<string, Array<{ id: string; name: string; slug: string }>>();
    if (!memberIds.length) return map;
    const raw = await this.memberModalities
      .createQueryBuilder("mm")
      .innerJoin("mm.modality", "mod")
      .select("mm.memberId", "memberId")
      .addSelect("mod.id", "id")
      .addSelect("mod.name", "name")
      .addSelect("mod.slug", "slug")
      .where("mm.memberId IN (:...memberIds)", { memberIds })
      .andWhere("mm.endedAt IS NULL")
      .orderBy("mod.order", "ASC")
      .addOrderBy("mod.name", "ASC")
      .getRawMany<{ memberId: string; id: string; name: string; slug: string }>();
    for (const row of raw) {
      const list = map.get(row.memberId) ?? [];
      list.push({ id: row.id, name: row.name, slug: row.slug });
      map.set(row.memberId, list);
    }
    return map;
  }

  private async assertModalities(ids: string[]) {
    const unique = [...new Set(ids.map((id) => id.trim()).filter(Boolean))];
    if (!unique.length) return unique;
    const found = await this.modalities.find({ where: { id: In(unique) }, select: ["id"] });
    if (found.length !== unique.length) {
      throw new BadRequestException("Uma ou mais modalidades não existem.");
    }
    return unique;
  }

  /** Returns whether the active enrolment set changed. Never logs card numbers. */
  private async syncModalities(
    memberId: string,
    modalityIds: string[],
    manager?: EntityManager,
  ): Promise<boolean> {
    const repo = manager ? manager.withRepository(this.memberModalities) : this.memberModalities;
    const unique = await this.assertModalities(modalityIds);
    const existing = await repo.find({ where: { memberId } });
    const activeBefore = existing
      .filter((row) => !row.endedAt)
      .map((row) => row.modalityId)
      .sort()
      .join(",");
    const now = new Date();
    const wanted = new Set(unique);
    for (const row of existing) {
      if (wanted.has(row.modalityId)) {
        if (row.endedAt) {
          row.endedAt = null;
          row.startedAt = now;
        }
        wanted.delete(row.modalityId);
      } else if (!row.endedAt) {
        row.endedAt = now;
      }
    }
    const inserts = [...wanted].map((modalityId) =>
      repo.create({ memberId, modalityId, startedAt: now, endedAt: null }),
    );
    if (existing.length || inserts.length) {
      await repo.save([...existing, ...inserts]);
    }
    const activeAfter = unique.slice().sort().join(",");
    return activeBefore !== activeAfter;
  }

  private toExportRow(
    item: {
      memberNumber?: string | null;
      fullName?: string | null;
      modalities?: Array<{ name: string }>;
      membershipPlan?: { name: string } | null;
      periodPaymentStatus: PeriodPaymentStatus;
      periodAmountCents: number;
      periodPaidAt: string | null;
      isAthlete?: boolean;
      isMember?: boolean;
    },
    period: string,
  ): MemberExportRow {
    return {
      memberNumber: item.memberNumber ?? null,
      fullName: item.fullName ?? "",
      modalities: (item.modalities ?? []).map((m) => m.name).join(", "),
      plan: item.isMember ? (item.membershipPlan?.name ?? "") : "",
      period,
      paymentStatus: item.periodPaymentStatus,
      amountCents: item.periodAmountCents,
      paidAt: item.periodPaidAt,
    };
  }

  private async loadPlanMap(rows: Member[]): Promise<Map<string, Plan>> {
    const ids = [
      ...new Set(
        rows.map((m) => m.membershipPlanId).filter((v): v is string => !!v),
      ),
    ];
    if (ids.length === 0) return new Map();
    const plans = await this.plans.find({ where: { id: In(ids) } });
    return new Map(plans.map((p) => [p.id, p]));
  }

  private async overdueCounts(
    memberIds: string[],
    kinds: ChargeKind[],
  ): Promise<Map<string, number>> {
    if (memberIds.length === 0 || kinds.length === 0) return new Map();
    const raw = await this.charges
      .createQueryBuilder("c")
      .select("c.memberId", "memberId")
      .addSelect("COUNT(*)", "count")
      .where("c.memberId IN (:...memberIds)", { memberIds })
      .andWhere("c.kind IN (:...kinds)", { kinds })
      .andWhere("c.status IN (:...statuses)", {
        statuses: [ChargeStatus.PENDING, ChargeStatus.PARTIAL],
      })
      .andWhere("c.dueDate < :today", { today: todayLisbonDateString() })
      .groupBy("c.memberId")
      .getRawMany<{ memberId: string; count: string }>();
    return new Map(raw.map((r) => [r.memberId, Number(r.count)]));
  }

  /**
   * List row. The Cartão de Cidadão number and the address are dropped here so bulk
   * list payloads never carry them; only GET /members/:id adds them back.
   */
  private toListItem(member: Member, planMap: Map<string, Plan>, overdueCount: number) {
    const rest: Partial<Member> = { ...member };
    // Deprecated training plan: never sent to the admin UI.
    delete rest.trainingPlan;
    delete rest.trainingPlanId;
    delete rest.membershipPlan;
    delete rest.citizenCardNumber;
    delete rest.address;
    return {
      ...rest,
      membershipPlan: planSummary(
        member.membershipPlanId ? planMap.get(member.membershipPlanId) : null,
      ),
      overdueCount,
    };
  }
}
