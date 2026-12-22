import {
  BadRequestException,
  ConflictException,
  Inject,
  Injectable,
  NotFoundException,
  Optional,
} from "@nestjs/common";
import { InjectDataSource } from "@nestjs/typeorm";
import {
  Charge,
  ChargeKind,
  ChargeStatus,
  ChargeWaiverReason,
  Member,
  MemberStatus,
  Modality,
  Payment,
  REGISTRATION_PERIOD,
} from "@vh/database";
import { getFormat, getBrandConfig } from "@vh/shared";
import { DataSource, type EntityManager } from "typeorm";
import { AuditService } from "../billing/audit.service";
import {
  buildCsv,
  chargeStatusFromPaid,
  formatEurosCsv,
  lisbonDate,
  todayLisbonDateString,
} from "../billing/billing.utils";
import { BillingAutomationService } from "../billing/billing-automation.service";
import { escapeLike, parsePagination } from "../billing/pagination";
import {
  joinPdfParts,
  lisbonPdfTimestamp,
  PdfBrandService,
  renderBrandedTablePdf,
  type PdfClubBrand,
  type PdfTableColumn,
} from "../pdf";
import {
  LEGACY_BULK_MAX,
  REGISTRATION_FILTER_STATUS,
  REGISTRATION_STATUS_LABEL,
  type RegistrationFilter,
  type RegistrationStatus,
  parseRegistrationFilter,
  registrationStatusSql,
} from "./registration-status";

export type RegistrationActor = { id?: string | null; role?: string | null };

export type RegistrationListFilters = {
  status?: string;
  modalityId?: string;
  memberStatus?: string;
  search?: string;
  page?: string | number;
  limit?: string | number;
};

export type RegistrationRow = {
  memberId: string;
  fullName: string;
  photoKey: string | null;
  memberStatus: MemberStatus;
  joinedAt: string | null;
  modalities: Array<{ id: string; name: string }>;
  registrationStatus: RegistrationStatus;
  chargeId: string | null;
  amountCents: number;
  owedCents: number;
  paidAt: string | null;
  waiverReason: ChargeWaiverReason | null;
  waiverNote: string | null;
};

export type RegistrationSummary = {
  total: number;
  paid: number;
  owed: number;
  owedCents: number;
  legacy: number;
  exempt: number;
  none: number;
};

export type LegacySkip = { memberId: string; fullName: string | null; reason: string };

export const REGISTRATIONS_EXPORT_MAX_ROWS = 5000;
export { LEGACY_BULK_MAX };

const MEMBER_STATUS_LABEL: Record<MemberStatus, string> = {
  [MemberStatus.ACTIVE]: "Ativo",
  [MemberStatus.PAUSED]: "Em pausa",
  [MemberStatus.LEFT]: "Saiu",
};

/** Title of the PDF and slug of the file name, by registration filter. */
const EXPORT_NAMING: Record<RegistrationFilter, { title: string; slug: string }> = {
  all: { title: "Lista de inscritos", slug: "todos" },
  paid: { title: "Inscrições pagas", slug: "pagas" },
  owed: { title: "Inscrições por pagar", slug: "por-pagar" },
  legacy: { title: "Inscrições anteriores à app", slug: "anteriores-a-app" },
  exempt: { title: "Inscrições isentas", slug: "isentas" },
  none: { title: "Atletas sem registo de inscrição", slug: "sem-registo" },
};

const SKIP_REASON = {
  notFound: "Atleta não encontrado.",
  notAthlete: "Este registo não é atleta.",
  hasPayments:
    "A inscrição já tem pagamentos registados (paga ou parcial); não pode ser marcada como anterior à app.",
  alreadyLegacy: "A inscrição já está marcada como anterior à app.",
} as const;

type LegacyOutcome =
  | { changed: true; memberId: string; fullName: string; chargeId: string }
  | { changed: false; memberId: string; fullName: string | null; reason: string; code: keyof typeof SKIP_REASON };

type RawRow = {
  memberId: string;
  fullName: string;
  photoKey: string | null;
  memberStatus: MemberStatus;
  joinedAt: string | Date | null;
  chargeId: string | null;
  amountCents: number | string | null;
  paidCents: number | string | null;
  paidAt: string | Date | null;
  waiverReason: ChargeWaiverReason | null;
  waiverNote: string | null;
  registrationStatus: RegistrationStatus;
};

function isoDate(value: string | Date | null): string | null {
  if (!value) return null;
  if (value instanceof Date) return value.toISOString().slice(0, 10);
  return String(value).slice(0, 10);
}

function isoDateTime(value: string | Date | null): string | null {
  if (!value) return null;
  return value instanceof Date ? value.toISOString() : String(value);
}

/** CSV/PDF exports stay Portuguese regardless of the public site language. */
const pt = getFormat("pt");

function formatDatePt(iso: string | null): string {
  return pt.formatDate(iso);
}

/** «8 de dezembro de 2026, 18:45» in Europe/Lisbon (always pt-PT for exports). */
export function lisbonDateTimeLabel(now = new Date()): string {
  return lisbonPdfTimestamp(now);
}

/**
 * «Inscritos»: the registration (inscrição) of every athlete, derived from their single
 * REGISTRATION / INSCRICAO charge, with consultation, exports and the «Anterior à app»
 * marking (single, bulk and undo). Every mutation is audited in its transaction.
 */
@Injectable()
export class RegistrationsService {
  constructor(
    @InjectDataSource() private readonly dataSource: DataSource,
    @Inject(AuditService) private readonly audit: AuditService,
    @Inject(BillingAutomationService) private readonly automation: BillingAutomationService,
    @Optional() @Inject(PdfBrandService) private readonly pdfBrand?: PdfBrandService,
  ) {}

  // ── consultation ─────────────────────────────────────────────────────────

  async list(filters: RegistrationListFilters) {
    const status = parseRegistrationFilter(filters.status);
    const { page, limit, skip } = parsePagination(filters.page, filters.limit, {
      defaultLimit: 50,
      maxLimit: 200,
    });
    const base = this.baseQuery(filters);
    const summary = await this.summaryFor(base);
    const statusClause = this.statusClause(status, base.params);
    const totalRows: Array<{ count: string | number }> = await this.dataSource.query(
      `${base.cte} SELECT COUNT(*) AS count FROM reg ${statusClause.sql}`,
      statusClause.params,
    );
    const pageParams = [...statusClause.params, limit, skip];
    const raw: RawRow[] = await this.dataSource.query(
      `${base.cte} SELECT * FROM reg ${statusClause.sql}
       ORDER BY "fullName" ASC, "memberId" ASC
       LIMIT $${pageParams.length - 1} OFFSET $${pageParams.length}`,
      pageParams,
    );
    const items = await this.toRows(raw);
    return {
      items,
      total: Number(totalRows[0]?.count ?? 0),
      page,
      limit,
      status,
      summary,
    };
  }

  async exportFile(
    format: "csv" | "pdf",
    filters: RegistrationListFilters,
    actor: RegistrationActor = {},
    now = new Date(),
  ) {
    const status = parseRegistrationFilter(filters.status);
    const base = this.baseQuery(filters);
    const statusClause = this.statusClause(status, base.params);
    const params = [...statusClause.params, REGISTRATIONS_EXPORT_MAX_ROWS + 1];
    const raw: RawRow[] = await this.dataSource.query(
      `${base.cte} SELECT * FROM reg ${statusClause.sql}
       ORDER BY "fullName" ASC, "memberId" ASC LIMIT $${params.length}`,
      params,
    );
    const truncated = raw.length > REGISTRATIONS_EXPORT_MAX_ROWS;
    const rows = await this.toRows(truncated ? raw.slice(0, REGISTRATIONS_EXPORT_MAX_ROWS) : raw);
    const naming = EXPORT_NAMING[status];
    const filename = `inscritos-${naming.slug}-${lisbonDate(now).ymd}.${format}`;

    let buffer: Buffer;
    let contentType: string;
    if (format === "csv") {
      buffer = Buffer.from(buildRegistrationsCsv(rows), "utf8");
      contentType = "text/csv; charset=utf-8";
    } else {
      const filterLine = await this.filtersLabel(status, filters);
      const brand = (await this.pdfBrand?.loadClubBrand()) ?? { name: getBrandConfig().clubName };
      buffer = await renderRegistrationsPdf(rows, {
        title: naming.title,
        generatedAt: now,
        filters: filterLine,
        truncated,
        brand,
      });
      contentType = "application/pdf";
    }

    await this.audit.record({
      actorUserId: actor.id ?? null,
      actorRole: actor.role ?? null,
      action: "REGISTRATIONS_EXPORTED",
      entityType: "Charge",
      metadata: {
        format,
        count: rows.length,
        status,
        modalityId: filters.modalityId?.trim() || null,
        memberStatus: filters.memberStatus?.trim() || null,
        search: Boolean(filters.search?.trim()),
        truncated,
      },
    });
    return { buffer, contentType, filename, truncated };
  }

  // ── «Anterior à app» ─────────────────────────────────────────────────────

  /**
   * PENDING with no payments → WAIVED + LEGACY; no registration → a WAIVED + LEGACY charge
   * of 0,00 €; an exemption (WAIVED + OTHER) becomes LEGACY; PAID / PARTIAL (or any payment)
   * is refused. Already LEGACY answers `changed: false`.
   */
  async markLegacy(memberId: string, actor: RegistrationActor = {}) {
    const outcome = await this.dataSource.transaction((manager) =>
      this.applyLegacy(memberId.trim(), manager, actor),
    );
    if (!outcome.changed) {
      if (outcome.code === "notFound") throw new NotFoundException(outcome.reason);
      if (outcome.code === "notAthlete") throw new BadRequestException(outcome.reason);
      if (outcome.code === "hasPayments") throw new ConflictException(outcome.reason);
    }
    return { changed: outcome.changed, memberId: outcome.memberId };
  }

  /** Same rule for up to 200 athletes in one transaction; never fails on a single skip. */
  async markLegacyBulk(memberIds: string[], actor: RegistrationActor = {}) {
    const ids = [...new Set(memberIds.map((id) => id.trim()).filter(Boolean))];
    if (!ids.length) throw new BadRequestException("Seleciona pelo menos um atleta.");
    if (ids.length > LEGACY_BULK_MAX) {
      throw new BadRequestException(`No máximo ${LEGACY_BULK_MAX} atletas de cada vez.`);
    }
    return this.dataSource.transaction(async (manager) => {
      const changed: Array<{ memberId: string; fullName: string }> = [];
      const skipped: LegacySkip[] = [];
      for (const id of ids) {
        const outcome = await this.applyLegacy(id, manager, actor, { bulk: true });
        if (outcome.changed) changed.push({ memberId: outcome.memberId, fullName: outcome.fullName });
        else skipped.push({ memberId: outcome.memberId, fullName: outcome.fullName, reason: outcome.reason });
      }
      await this.audit.record(
        {
          actorUserId: actor.id ?? null,
          actorRole: actor.role ?? null,
          action: "REGISTRATIONS_LEGACY_BULK",
          entityType: "Charge",
          metadata: {
            requested: ids.length,
            changed: changed.length,
            skipped: skipped.length,
            memberIds: changed.map((c) => c.memberId),
          },
        },
        manager,
      );
      return { changed, skipped };
    });
  }

  /** WAIVED + LEGACY with no payments → PENDING with the current settings fee. */
  async undoLegacy(memberId: string, actor: RegistrationActor = {}) {
    const id = memberId.trim();
    return this.dataSource.transaction(async (manager) => {
      const member = await manager.getRepository(Member).findOneBy({ id });
      if (!member || !member.isAthlete) throw new NotFoundException(SKIP_REASON.notFound);
      const charge = await this.lockRegistration(id, manager);
      if (
        !charge ||
        charge.status !== ChargeStatus.WAIVED ||
        charge.waiverReason !== ChargeWaiverReason.LEGACY
      ) {
        throw new ConflictException("A inscrição deste atleta não está marcada como anterior à app.");
      }
      if ((await this.paidFor(charge.id, manager)) > 0) {
        throw new ConflictException(SKIP_REASON.hasPayments);
      }
      const settings = await this.automation.getSettings(manager);
      const fee = settings.registrationFeeCents;
      const before = { status: charge.status, waiverReason: charge.waiverReason, amountCents: charge.amountCents };
      await manager.getRepository(Charge).update(
        { id: charge.id },
        {
          status: chargeStatusFromPaid(fee, 0),
          waiverReason: null,
          waivedReason: null,
          amountCents: fee,
          suggestedAmountCents: fee,
          amountOverridden: false,
          overrideReason: null,
          overriddenByUserId: null,
          dueDate: todayLisbonDateString(),
        },
      );
      await this.audit.record(
        {
          actorUserId: actor.id ?? null,
          actorRole: actor.role ?? null,
          action: "REGISTRATION_LEGACY_UNDONE",
          entityType: "Charge",
          entityId: charge.id,
          metadata: { memberId: id, before, after: { status: ChargeStatus.PENDING, amountCents: fee } },
        },
        manager,
      );
      return { changed: true, memberId: id };
    });
  }

  // ── internals ────────────────────────────────────────────────────────────

  private async applyLegacy(
    memberId: string,
    manager: EntityManager,
    actor: RegistrationActor,
    extra: Record<string, unknown> = {},
  ): Promise<LegacyOutcome> {
    const member = await manager.getRepository(Member).findOneBy({ id: memberId });
    if (!member) return { changed: false, memberId, fullName: null, reason: SKIP_REASON.notFound, code: "notFound" };
    if (!member.isAthlete) {
      return { changed: false, memberId, fullName: member.fullName, reason: SKIP_REASON.notAthlete, code: "notAthlete" };
    }

    let charge = await this.lockRegistration(memberId, manager);
    if (!charge) {
      const inserted = await this.automation.insertRegistrationCharge(
        memberId,
        { mode: "LEGACY" },
        manager,
        actor,
        { legacyMarked: true, ...extra },
      );
      if (inserted !== "skipped") {
        const created = await this.lockRegistration(memberId, manager);
        return { changed: true, memberId, fullName: member.fullName, chargeId: created?.id ?? "" };
      }
      // Created concurrently: continue with the row that won.
      charge = await this.lockRegistration(memberId, manager);
      if (!charge) throw new ConflictException("A inscrição mudou entretanto. Tenta novamente.");
    }

    if (charge.status === ChargeStatus.WAIVED && charge.waiverReason === ChargeWaiverReason.LEGACY) {
      return { changed: false, memberId, fullName: member.fullName, reason: SKIP_REASON.alreadyLegacy, code: "alreadyLegacy" };
    }
    const paid = await this.paidFor(charge.id, manager);
    if (paid > 0 || charge.status === ChargeStatus.PAID || charge.status === ChargeStatus.PARTIAL) {
      return { changed: false, memberId, fullName: member.fullName, reason: SKIP_REASON.hasPayments, code: "hasPayments" };
    }

    const before = { status: charge.status, waiverReason: charge.waiverReason ?? null };
    await manager.getRepository(Charge).update(
      { id: charge.id },
      { status: ChargeStatus.WAIVED, waiverReason: ChargeWaiverReason.LEGACY, waivedReason: null },
    );
    await this.audit.record(
      {
        actorUserId: actor.id ?? null,
        actorRole: actor.role ?? null,
        action: "CHARGE_WAIVED",
        entityType: "Charge",
        entityId: charge.id,
        metadata: {
          memberId,
          kind: ChargeKind.REGISTRATION,
          waiverReason: ChargeWaiverReason.LEGACY,
          legacyMarked: true,
          before,
          ...extra,
        },
      },
      manager,
    );
    return { changed: true, memberId, fullName: member.fullName, chargeId: charge.id };
  }

  /** The member's REGISTRATION / INSCRICAO charge, locked FOR UPDATE (or null). */
  private lockRegistration(memberId: string, manager: EntityManager): Promise<Charge | null> {
    return manager
      .getRepository(Charge)
      .createQueryBuilder("c")
      .setLock("pessimistic_write")
      .where("c.memberId = :memberId", { memberId })
      .andWhere("c.kind = :kind", { kind: ChargeKind.REGISTRATION })
      .andWhere("c.period = :period", { period: REGISTRATION_PERIOD })
      .getOne();
  }

  private async paidFor(chargeId: string, manager: EntityManager): Promise<number> {
    const raw = await manager
      .getRepository(Payment)
      .createQueryBuilder("p")
      .select("COALESCE(SUM(p.amountCents), 0)", "sum")
      .where("p.chargeId = :chargeId", { chargeId })
      .getRawOne<{ sum: string }>();
    return Number(raw?.sum ?? 0);
  }

  /**
   * CTE «reg»: one row per athlete matching the non-status filters, with the derived
   * registration status. Parameters are positional ($1…).
   */
  private baseQuery(filters: RegistrationListFilters): { cte: string; params: unknown[] } {
    const params: unknown[] = [ChargeKind.REGISTRATION, REGISTRATION_PERIOD];
    const where = [`m."isAthlete" = true`];
    const memberStatus = filters.memberStatus?.trim();
    if (memberStatus) {
      if (!(Object.values(MemberStatus) as string[]).includes(memberStatus)) {
        throw new BadRequestException("Filtro «memberStatus» inválido (ACTIVE, PAUSED ou LEFT).");
      }
      params.push(memberStatus);
      where.push(`m.status = $${params.length}`);
    }
    const modalityId = filters.modalityId?.trim();
    if (modalityId) {
      params.push(modalityId);
      where.push(
        `EXISTS (SELECT 1 FROM "MemberModality" mm WHERE mm."memberId" = m.id AND mm."endedAt" IS NULL AND mm."modalityId" = $${params.length})`,
      );
    }
    const search = filters.search?.trim();
    if (search) {
      params.push(`%${escapeLike(search.slice(0, 120))}%`);
      const p = `$${params.length}`;
      where.push(
        `(m."fullName" ILIKE ${p} ESCAPE '\\' OR m.email ILIKE ${p} ESCAPE '\\' OR m.phone ILIKE ${p} ESCAPE '\\')`,
      );
    }
    const cte = `WITH reg AS (
      SELECT
        m.id AS "memberId",
        m."fullName" AS "fullName",
        m."photoKey" AS "photoKey",
        m.status AS "memberStatus",
        m."joinedAt" AS "joinedAt",
        rc.id AS "chargeId",
        rc."amountCents" AS "amountCents",
        COALESCE(pay.paid, 0) AS "paidCents",
        pay."lastPaidAt" AS "paidAt",
        rc."waiverReason" AS "waiverReason",
        rc."waivedReason" AS "waiverNote",
        ${registrationStatusSql("rc")} AS "registrationStatus"
      FROM "Member" m
      LEFT JOIN "Charge" rc
        ON rc."memberId" = m.id AND rc.kind = $1 AND rc.period = $2
      LEFT JOIN LATERAL (
        SELECT SUM(p."amountCents") AS paid, MAX(p."paidAt") AS "lastPaidAt"
        FROM "Payment" p WHERE p."chargeId" = rc.id
      ) pay ON true
      WHERE ${where.join(" AND ")}
    )`;
    return { cte, params };
  }

  private statusClause(status: RegistrationFilter, params: unknown[]) {
    if (status === "all") return { sql: "", params: [...params] };
    const next = [...params, REGISTRATION_FILTER_STATUS[status]];
    return { sql: `WHERE "registrationStatus" = $${next.length}`, params: next };
  }

  /** Cards: totals per derived status for the current non-status filters. */
  private async summaryFor(base: { cte: string; params: unknown[] }): Promise<RegistrationSummary> {
    const raw: Array<{ status: RegistrationStatus; count: string | number; owed: string | number }> =
      await this.dataSource.query(
        `${base.cte}
         SELECT "registrationStatus" AS status, COUNT(*) AS count,
           COALESCE(SUM(CASE WHEN "registrationStatus" = 'OWED'
             THEN GREATEST(0, "amountCents" - "paidCents") ELSE 0 END), 0) AS owed
         FROM reg GROUP BY "registrationStatus"`,
        base.params,
      );
    const summary: RegistrationSummary = { total: 0, paid: 0, owed: 0, owedCents: 0, legacy: 0, exempt: 0, none: 0 };
    const key: Record<RegistrationStatus, keyof RegistrationSummary> = {
      PAID: "paid",
      OWED: "owed",
      LEGACY: "legacy",
      EXEMPT: "exempt",
      NONE: "none",
    };
    for (const r of raw) {
      const count = Number(r.count ?? 0);
      summary[key[r.status]] += count;
      summary.total += count;
      if (r.status === "OWED") summary.owedCents += Number(r.owed ?? 0);
    }
    return summary;
  }

  private async toRows(raw: RawRow[]): Promise<RegistrationRow[]> {
    const ids = raw.map((r) => r.memberId);
    const modalities = new Map<string, Array<{ id: string; name: string }>>();
    if (ids.length) {
      const rows: Array<{ memberId: string; id: string; name: string }> = await this.dataSource.query(
        `SELECT mm."memberId" AS "memberId", mod.id AS id, mod.name AS name
         FROM "MemberModality" mm
         INNER JOIN "Modality" mod ON mod.id = mm."modalityId"
         WHERE mm."memberId" = ANY($1) AND mm."endedAt" IS NULL
         ORDER BY mod."order" ASC, mod.name ASC`,
        [ids],
      );
      for (const row of rows) {
        const list = modalities.get(row.memberId) ?? [];
        list.push({ id: row.id, name: row.name });
        modalities.set(row.memberId, list);
      }
    }
    return raw.map((r) => {
      const amount = Number(r.amountCents ?? 0);
      const paid = Number(r.paidCents ?? 0);
      return {
        memberId: r.memberId,
        fullName: r.fullName,
        photoKey: r.photoKey ?? null,
        memberStatus: r.memberStatus,
        joinedAt: isoDate(r.joinedAt),
        modalities: modalities.get(r.memberId) ?? [],
        registrationStatus: r.registrationStatus,
        chargeId: r.chargeId,
        amountCents: amount,
        owedCents: r.registrationStatus === "OWED" ? Math.max(0, amount - paid) : 0,
        paidAt: r.registrationStatus === "PAID" ? isoDateTime(r.paidAt) : null,
        waiverReason: r.waiverReason ?? null,
        waiverNote: r.waiverNote ?? null,
      };
    });
  }

  /** «Filtros: …» line of the PDF, in pt-PT. */
  private async filtersLabel(status: RegistrationFilter, filters: RegistrationListFilters) {
    const parts: string[] = [];
    if (status !== "all") parts.push(`Inscrição: ${REGISTRATION_STATUS_LABEL[REGISTRATION_FILTER_STATUS[status]]}`);
    const modalityId = filters.modalityId?.trim();
    if (modalityId) {
      const modality = await this.dataSource.getRepository(Modality).findOneBy({ id: modalityId });
      parts.push(`Modalidade: ${modality?.name ?? modalityId}`);
    }
    const memberStatus = filters.memberStatus?.trim() as MemberStatus | undefined;
    if (memberStatus) parts.push(`Estado do atleta: ${MEMBER_STATUS_LABEL[memberStatus] ?? memberStatus}`);
    const search = filters.search?.trim();
    if (search) parts.push(`Pesquisa: «${search.slice(0, 60)}»`);
    return parts.length ? `Filtros: ${parts.join(" · ")}` : "Filtros: nenhum (todos os atletas)";
  }
}

// ── exports ────────────────────────────────────────────────────────────────

function registrationCell(row: RegistrationRow): string {
  return REGISTRATION_STATUS_LABEL[row.registrationStatus];
}

export function buildRegistrationsCsv(rows: RegistrationRow[]): string {
  return buildCsv(
    [
      "Nome",
      "Estado do atleta",
      "Modalidades",
      "Data de entrada",
      "Inscrição",
      "Valor em falta (EUR)",
      "Data de pagamento",
      "Motivo da isenção",
    ],
    rows.map((r) => [
      r.fullName,
      MEMBER_STATUS_LABEL[r.memberStatus] ?? r.memberStatus,
      r.modalities.map((m) => m.name).join(", "),
      formatDatePt(r.joinedAt),
      registrationCell(r),
      formatEurosCsv(r.owedCents),
      r.paidAt ? formatDatePt(r.paidAt) : "",
      r.registrationStatus === "EXEMPT" ? (r.waiverNote ?? "") : "",
    ]),
  );
}

export function renderRegistrationsPdf(
  rows: RegistrationRow[],
  meta: {
    title: string;
    generatedAt: Date;
    filters: string;
    truncated?: boolean;
    brand?: PdfClubBrand | null;
  },
): Promise<Buffer> {
  const totalOwed = rows.reduce((sum, r) => sum + r.owedCents, 0);
  const filterLine = joinPdfParts([
    meta.filters,
    meta.truncated ? `Lista limitada aos primeiros ${REGISTRATIONS_EXPORT_MAX_ROWS} atletas.` : null,
  ]);
  const columns: Array<PdfTableColumn<RegistrationRow>> = [
    { label: "Nome", width: 150, get: (r) => r.fullName },
    {
      label: "Estado do atleta",
      width: 70,
      get: (r) => MEMBER_STATUS_LABEL[r.memberStatus] ?? r.memberStatus,
    },
    {
      label: "Modalidades",
      width: 105,
      get: (r) => r.modalities.map((m) => m.name).join(", ") || "-",
    },
    { label: "Data de entrada", width: 72, get: (r) => formatDatePt(r.joinedAt) },
    { label: "Inscrição", width: 65, get: registrationCell },
    {
      label: "Valor em falta",
      width: 60,
      align: "right",
      get: (r) => (r.owedCents > 0 ? `${formatEurosCsv(r.owedCents)} €` : "-"),
    },
  ];

  return renderBrandedTablePdf(rows, {
    title: meta.title,
    filters: filterLine,
    generatedAt: meta.generatedAt,
    brand: meta.brand,
    layout: "portrait",
    emptyText: "Nenhum atleta corresponde aos filtros.",
    columns,
    summary: joinPdfParts([
      `${rows.length} ${rows.length === 1 ? "atleta" : "atletas"}`,
      `Total em falta: ${formatEurosCsv(totalOwed)} €`,
    ]),
  });
}
